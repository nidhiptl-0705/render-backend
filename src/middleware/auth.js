import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-prod';

export const auth = async (req, res, next) => {
	try {
		// Prefer Authorization header over cookie to avoid stale cookie tokens
		const authHeader = req.header('Authorization')?.replace('Bearer ', '');
		const cookieToken = req.cookies.token;
		const token = authHeader || cookieToken;
		
		if (!token) {
			return res.status(401).json({ message: 'Access denied. No token provided.' });
		}

		const decoded = jwt.verify(token, JWT_SECRET);
		const user = await User.findById(decoded.userId).select('-passwordHash');
		
		if (!user) {
			return res.status(401).json({ message: 'Invalid token.' });
		}

		req.user = user;
		next();
	} catch (error) {
		res.status(401).json({ message: 'Invalid token.' });
	}
};

export const adminAuth = async (req, res, next) => {
	try {
		// Run base auth; if it already handled the response (e.g., 401), stop here
		await auth(req, res, () => {});
		if (!req.user) {
			return; // auth() already sent the response
		}
		
		if (req.user.role !== 'admin') {
			return res.status(403).json({ message: 'Access denied. Admin role required.' });
		}
		
		next();
	} catch (error) {
		res.status(403).json({ message: 'Admin access required.' });
	}
};
