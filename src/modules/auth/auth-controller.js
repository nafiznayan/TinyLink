import { registerUser, loginUser, getCurrentUser } from './auth-service.js';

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

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      signed: true,
      maxAge: 24 * 60 * 60 * 1000,
    });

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
    res.clearCookie('token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      signed: true,
    });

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
