import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-prod';

// Login
router.post('/login', async (req, res) => {
	try {
		const { username, password } = req.body;
		
		const user = await User.findOne({ username }).populate('department');
		if (!user) {
			return res.status(400).json({ message: 'Invalid credentials' });
		}
		
		const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
		if (!isPasswordValid) {
			return res.status(400).json({ message: 'Invalid credentials' });
		}
		
		const token = jwt.sign(
			{ userId: user._id, role: user.role },
			JWT_SECRET,
			{ expiresIn: '24h' }
		);
		
		res.cookie('token', token, {
			httpOnly: true,
			secure: process.env.NODE_ENV === 'production',
			maxAge: 24 * 60 * 60 * 1000 // 24 hours
		});
		
		res.json({
			user: {
				id: user._id,
				name: user.name,
				username: user.username,
				role: user.role,
				department: user.department
			},
			token
		});
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Register (Admin only)
router.post('/register', async (req, res) => {
	try {
		const { name, username, email, password, role, department, salaryPerDay } = req.body;
		
		const existingUser = await User.findOne({ username });
		if (existingUser) {
			return res.status(400).json({ message: 'User already exists' });
		}
		
		const passwordHash = await bcrypt.hash(password, 12);
		
		const user = new User({
			name,
			username,
			email,
			passwordHash,
			role: role || 'employee',
			department,
			salaryPerDay: salaryPerDay || 0
		});
		
		await user.save();
		
		res.status(201).json({
			message: 'User created successfully',
			user: {
				id: user._id,
				name: user.name,
				username: user.username,
				role: user.role
			}
		});
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Logout
router.post('/logout', (req, res) => {
	res.clearCookie('token');
	res.json({ message: 'Logged out successfully' });
});

// Get current user
router.get('/me', async (req, res) => {
	try {
		const token = req.cookies.token || req.header('Authorization')?.replace('Bearer ', '');
		
		if (!token) {
			return res.status(401).json({ message: 'No token provided' });
		}
		
		const decoded = jwt.verify(token, JWT_SECRET);
		const user = await User.findById(decoded.userId).populate('department').select('-passwordHash');
		
		if (!user) {
			return res.status(401).json({ message: 'Invalid token' });
		}
		
		res.json({ user });
	} catch (error) {
		res.status(401).json({ message: 'Invalid token' });
	}
});

export default router;
