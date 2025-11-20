import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import mockUsersData from '@/data/mockUsers.json';
import { AppError } from '../middleware/errorHandler';
import { cacheService } from './cache.service';

class AsyncQueue<T> {
  private queue: Array<{
    operation: () => Promise<T>;
    resolve: (value: T) => void;
    reject: (reason: unknown) => void;
  }> = [];
  private isProcessing = false;

  enqueue(operation: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push({ operation, resolve, reject });
      void this.processQueue();
    });
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessing) {
      return;
    }

    this.isProcessing = true;

    while (this.queue.length > 0) {
      const { operation, resolve, reject } = this.queue.shift()!;
      try {
        const result = await operation();
        resolve(result);
      } catch (error) {
        reject(error);
      }
    }

    this.isProcessing = false;
  }
}

const dbQueue = new AsyncQueue<any>();

const mockUsers: Record<string, any> = { ...mockUsersData };
const mockUsersFilePath = path.join(__dirname, '..', 'data', 'mockUsers.json');

async function persistMockUsers() {
  await fs.writeFile(mockUsersFilePath, JSON.stringify(mockUsers, null, 2), 'utf-8');
}

class UserService {
  private async simulateDbCall<T>(data: T, delay = 200): Promise<T> {
    return new Promise((resolve) => {
      setTimeout(() => resolve(data), delay);
    });
  }

  async getAllUsers() {
    const cacheKey = 'users:all';
    
    return cacheService.get(
      cacheKey,
      async () => {
        const users = await this.simulateDbCall(Object.values(mockUsers));
        return users;
      },
      60
    ) as Promise<any[]>;
  }

  async getUserById(id: string) {
    const cacheKey = `user:${id}`;
    
    return cacheService.get(
      cacheKey,
      () =>
        dbQueue.enqueue(async () => {
          const user = await this.simulateDbCall(mockUsers[id] || null);

          if (!user) {
            throw new AppError('User not found', 404);
          }

          return user;
        }),
      60
    ) as Promise<any>;
  }

 async createUser(userData: any) {
  return dbQueue.enqueue(async () => {
    if (!userData.name || !userData.email) {
      throw new AppError('Name and email are required', 400);
    }
    
    const existingUser = Object.values(mockUsers).find(
      (user: any) => user.email === userData.email
    );
    
    if (existingUser) {
      throw new AppError('Email already in use', 409);
    }
    
    const id = uuidv4();
    const newUser = { 
      id, 
      name: userData.name,
      email: userData.email,
      createdAt: new Date().toISOString()
    };
    
    mockUsers[id] = newUser;
    await persistMockUsers();
    
    await cacheService.delete('users:all');
    
    await cacheService.set(`user:${id}`, newUser);
    
    return newUser;
  });
}

  async updateUser(id: string, updateData: any) {
    return dbQueue.enqueue(async () => {
      if (!mockUsers[id]) {
        throw new AppError('User not found', 404);
      }
      
      if (updateData.id && updateData.id !== id) {
        throw new AppError('Cannot change user ID', 400);
      }
      
      if (updateData.email) {
        const existingUser = Object.values(mockUsers).find(
          (user: any) => user.email === updateData.email && user.id !== id
        );
        
        if (existingUser) {
          throw new AppError('Email already in use', 400);
        }
      }
      
      mockUsers[id] = { ...mockUsers[id], ...updateData, id };
      await persistMockUsers();
      
      await Promise.all([
        cacheService.delete(`user:${id}`),
        cacheService.delete('users:all')
      ]);
      
      return mockUsers[id];
    });
  }

  async deleteUser(id: string) {
    return dbQueue.enqueue(async () => {
      if (!mockUsers[id]) {
        throw new AppError('User not found', 404);
      }
      
      const deletedUser = mockUsers[id];
      delete mockUsers[id];
      await persistMockUsers();
      
      await Promise.all([
        cacheService.delete(`user:${id}`),
        cacheService.delete('users:all')
      ]);
      
      return deletedUser;
    });
  }

}

export const userService = new UserService();
