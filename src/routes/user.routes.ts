import { Router } from 'express';
import { userController } from '@/controllers/user.controller';
import { asyncHandler } from '../utils/asyncHandler';

export const userRouter = Router();

userRouter.get('/', asyncHandler(userController.getAllUsers));

userRouter.get('/:id', asyncHandler(userController.getUserById));

userRouter.post('/', asyncHandler(userController.createUser));

userRouter.put('/:id', asyncHandler(userController.updateUser));

userRouter.delete('/:id', asyncHandler(userController.deleteUser));

export default userRouter;
