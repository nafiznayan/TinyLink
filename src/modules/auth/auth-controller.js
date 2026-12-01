import { registerUser, loginUser, getCurrentUser } from './auth-service.js';
import env from '../../config/env.js';

// One definition for setting and clearing the auth cookie, so the two can never drift apart.
// SameSite=Strict: browsers never attach it to requests started by another site (CSRF defense).
// Secure in production: only sent over HTTPS.
const AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  signed: true,
  sameSite: 'strict',
  secure: env.nodeEnv === 'production',
};
const AUTH_COOKIE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

// Controller for user registration
export const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    const user = await registerUser({
      name,
      email,
      password,
    });

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
    };

    res.status(201).json({
      success: true,
      data: {
        user: safeUser,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Controller for user login
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const { user, token } = await loginUser({
      email,
      password,
    });

    res.cookie('token', token, { ...AUTH_COOKIE_OPTIONS, maxAge: AUTH_COOKIE_MAX_AGE_MS });

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
    };

    res.status(200).json({
      success: true,
      data: {
        user: safeUser,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Controller for getting current user
export const getMe = async (req, res, next) => {
  try {
    const user = await getCurrentUser(req.user.userId);

    const { password, ...safeUser } = user;

    res.status(200).json({
      success: true,
      data: {
        user: safeUser,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Controller for user logout
export const logout = async (req, res, next) => {
  try {
    // Must match the attributes used when setting it, or browsers won't clear it.
    res.clearCookie('token', AUTH_COOKIE_OPTIONS);

    res.status(200).json({
      success: true,
      data: {
        message: 'Logout successful',
      },
    });
  } catch (error) {
    next(error);
  }
};
