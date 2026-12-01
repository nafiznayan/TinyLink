import crypto from 'node:crypto';

import bcrypt from 'bcrypt';
import createHttpError from 'http-errors';
import { signToken } from '../../common/utils/jwt-utils.js';

import prisma from '../../config/database.js';

const BCRYPT_COST = 12;

// A hash of a random value nobody knows, with the same cost as real password hashes. Comparing
// against it makes a login for an unknown email take as long as a wrong password. Started once at
// load as a promise, so it never blocks startup.
const dummyHash = bcrypt.hash(crypto.randomBytes(32).toString('hex'), BCRYPT_COST);

// The database's unique constraint on email is the only race-free duplicate check: a "find, then
// create" pre-check lets two simultaneous sign-ups both pass the find. So we just try to create
// and translate the constraint violation (Prisma P2002) into a 409.
export const registerUser = async ({ name, email, password }) => {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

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

  // Always run bcrypt, even for an unknown email. Otherwise unknown emails answer much faster,
  // and response timing reveals which emails have accounts.
  const passwordMatched = await bcrypt.compare(password, user?.password ?? (await dummyHash));

  if (!user || !passwordMatched) {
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
