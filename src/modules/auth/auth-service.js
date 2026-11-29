import bcrypt from 'bcrypt';
import createHttpError from 'http-errors';
import { signToken } from '../../common/utils/jwt-utils.js';

import prisma from '../../config/database.js';

export const registerUser = async ({ name, email, password }) => {
  const existingUser = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (existingUser) {
    throw createHttpError(409, 'Email is already registered');
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      password: passwordHash,
    },
  });

  return user;
};

export const loginUser = async ({ email, password }) => {
  const user = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (!user) {
    throw createHttpError(401, 'Invalid login');
  }

  const passwordMatched = await bcrypt.compare(password, user.password);

  if (!passwordMatched) {
    throw createHttpError(401, 'Invalid login');
  }

  const token = await signToken(
    {
      userId: user.id,
    },
    {
      expiresIn: '1d',
    }
  );

  return {
    user,
    token,
  };
};

// Get current user
export const getCurrentUser = async userId => {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (!user) {
    throw createHttpError(404, 'User not found');
  }

  return user;
};
