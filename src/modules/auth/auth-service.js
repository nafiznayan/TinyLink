import bcrypt from 'bcrypt';
import createHttpError from 'http-errors';
import { signToken } from '../../common/utils/jwt-utils.js';

import prisma from '../../config/database.js';

// The database's unique constraint on email is the only race-free duplicate check: a "find, then
// create" pre-check lets two simultaneous sign-ups both pass the find. So we just try to create
// and translate the constraint violation (Prisma P2002) into a 409.
export const registerUser = async ({ name, email, password }) => {
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    return await prisma.user.create({
      data: {
        name,
        email,
        password: passwordHash,
      },
    });
  } catch (error) {
    if (error.code === 'P2002' && error.meta?.target?.includes('email')) {
      throw createHttpError(409, 'Email is already registered');
    }

    throw error;
  }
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
