import express from 'express';
import { auth } from '../middleware/auth.js';
import User from '../models/User.js';
import Leave from '../models/Leave.js';
import Eod from '../models/Eod.js';

const router = express.Router();

// Get employee profile
router.get('/profile', auth, async (req, res) => {
	try {
		const user = await User.findById(req.user._id)
			.populate('department')
			.select('-passwordHash');
		
		res.json(user);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Mark attendance (detailed)
router.post('/attendance', auth, async (req, res) => {
	try {
		const { date, present, status, checkIn, checkOut, checkInLocation, checkOutLocation } = req.body;
		if (!date) {
			return res.status(400).json({ message: 'date is required (YYYY-MM-DD)' });
		}

		const user = await User.findById(req.user._id);

		// Remove existing attendance record for this date
		user.attendance = (user.attendance || []).filter(a => a.date !== date);

		// Add new attendance record
		user.attendance.push({
			date,
			present: typeof present === 'boolean' ? present : (status ? status !== 'absent' : true),
			status,
			checkIn: checkIn || '',
			checkOut: checkOut || '',
			checkInLocation: checkInLocation || undefined,
			checkOutLocation: checkOutLocation || undefined
		});

		await user.save();

		const record = user.attendance.find(a => a.date === date);
		res.json(record);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Check-in with location
router.post('/attendance/check-in', auth, async (req, res) => {
	try {
		const { date, time, location } = req.body;
		const dateStr = date || new Date().toISOString().split('T')[0];
		const timeStr = time || new Date().toLocaleTimeString('en-GB', { hour12: false }).slice(0,5);

		const user = await User.findById(req.user._id);
		const idx = (user.attendance || []).findIndex(a => a.date === dateStr);
		if (idx >= 0) {
			user.attendance[idx].checkIn = timeStr;
			user.attendance[idx].present = true;
			user.attendance[idx].status = user.attendance[idx].status || 'present';
			if (location) user.attendance[idx].checkInLocation = location;
		} else {
			user.attendance.push({
				date: dateStr,
				present: true,
				status: 'present',
				checkIn: timeStr,
				checkOut: '',
				checkInLocation: location || undefined
			});
		}
		await user.save();
		const record = user.attendance.find(a => a.date === dateStr);
		res.json(record);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Check-out with location
router.post('/attendance/check-out', auth, async (req, res) => {
	try {
		const { date, time, location } = req.body;
		const dateStr = date || new Date().toISOString().split('T')[0];
		const timeStr = time || new Date().toLocaleTimeString('en-GB', { hour12: false }).slice(0,5);

		const user = await User.findById(req.user._id);
		const idx = (user.attendance || []).findIndex(a => a.date === dateStr);
		if (idx >= 0) {
			user.attendance[idx].checkOut = timeStr;
			if (location) user.attendance[idx].checkOutLocation = location;
		} else {
			// If no record exists, create with checkout only (edge case)
			user.attendance.push({
				date: dateStr,
				present: true,
				status: 'present',
				checkIn: '',
				checkOut: timeStr,
				checkOutLocation: location || undefined
			});
		}
		await user.save();
		const record = user.attendance.find(a => a.date === dateStr);
		res.json(record);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Get attendance history
router.get('/attendance', auth, async (req, res) => {
	try {
		const { startDate, endDate } = req.query;
		
		const user = await User.findById(req.user._id);
		let attendance = user.attendance;
		
		if (startDate && endDate) {
			attendance = attendance.filter(a => 
				a.date >= startDate && a.date <= endDate
			);
		}
		
		// Sort by date
		attendance.sort((a, b) => new Date(b.date) - new Date(a.date));
		
		res.json(attendance);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Submit End of Day (EOD)
router.post('/eod', auth, async (req, res) => {
  try {
    const { date, content } = req.body;
    if (!date || !content) {
      return res.status(400).json({ message: 'date and content are required' });
    }

    const doc = await Eod.findOneAndUpdate(
      { employee: req.user._id, date },
      { $set: { content } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    const populated = await doc.populate('employee', 'name username department');
    return res.status(201).json(populated);
  } catch (error) {
    return res.status(500).json({ message: 'Server error' });
  }
});

// Get my EODs
router.get('/eod', auth, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const query = { employee: req.user._id };
    if (startDate && endDate) {
      query.date = { $gte: startDate, $lte: endDate };
    }
    const eods = await Eod.find(query)
      .sort({ date: -1 })
      .populate('employee', 'name username');
    return res.json(eods);
  } catch (error) {
    return res.status(500).json({ message: 'Server error' });
  }
});

// Update my EOD
router.put('/eod/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const { date, content } = req.body;
    
    if (!date || !content) {
      return res.status(400).json({ message: 'date and content are required' });
    }

    const eod = await Eod.findOne({ _id: id, employee: req.user._id });
    if (!eod) {
      return res.status(404).json({ message: 'EOD not found' });
    }

    eod.date = date;
    eod.content = content;
    await eod.save();

    const populated = await eod.populate('employee', 'name username department');
    return res.json(populated);
  } catch (error) {
    return res.status(500).json({ message: 'Server error' });
  }
});

// Submit leave request
router.post('/leaves', auth, async (req, res) => {
	try {
		const { leaveType, startDate, endDate, reason } = req.body;
		if (!leaveType || !startDate || !endDate || !reason) {
			return res.status(400).json({ message: 'leaveType, startDate, endDate and reason are required' });
		}

		// Validate leaveType against model enum
		const allowedTypes = ['sick', 'vacation', 'personal', 'maternity', 'paternity', 'casual', 'annual'];
		if (!allowedTypes.includes(leaveType)) {
			return res.status(400).json({ message: `Invalid leaveType. Allowed: ${allowedTypes.join(', ')}` });
		}

		// Basic date shape check (YYYY-MM-DD)
		const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
		if (!isoDateRegex.test(startDate) || !isoDateRegex.test(endDate)) {
			return res.status(400).json({ message: 'Dates must be in YYYY-MM-DD format' });
		}
		if (endDate < startDate) {
			return res.status(400).json({ message: 'endDate cannot be before startDate' });
		}
		
		const leave = new Leave({
			employee: req.user._id,
			leaveType,
			startDate,
			endDate,
			reason
		});
		
		await leave.save();
		
		const savedLeave = await Leave.findById(leave._id)
			.populate('employee', 'name username department');
		
		res.status(201).json(savedLeave);
	} catch (error) {
		if (error?.name === 'ValidationError') {
			return res.status(400).json({ message: error.message });
		}
		res.status(500).json({ message: 'Server error' });
	}
});

// Get employee's leave history
router.get('/leaves', auth, async (req, res) => {
	try {
		const leaves = await Leave.find({ employee: req.user._id })
			.sort({ createdAt: -1 });
		
		res.json(leaves);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Get salary information
router.get('/salary', auth, async (req, res) => {
	try {
		const { startDate, endDate } = req.query;
		
		if (!startDate || !endDate) {
			return res.status(400).json({ message: 'Start date and end date are required' });
		}
		
		const user = await User.findById(req.user._id);
		
		// Calculate salary for the date range
		const { calculateSalary } = await import('../utils/salary.js');
		const salaryData = calculateSalary(
			user.attendance,
			user.salaryPerDay,
			startDate,
			endDate
		);
		
		res.json(salaryData);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

export default router;
