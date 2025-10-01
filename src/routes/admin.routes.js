import express from 'express';
import mongoose from 'mongoose';
import { adminAuth } from '../middleware/auth.js';
import User from '../models/User.js';
import Department from '../models/Department.js';
import Leave from '../models/Leave.js';
import { calculateSalary } from '../utils/salary.js';
import Eod from '../models/Eod.js';
import GeofenceLocation from '../models/GeofenceLocation.js';
import bcrypt from 'bcryptjs';

const router = express.Router();
// Admin daily attendance APIs
router.get('/attendance', adminAuth, async (req, res) => {
	try {
		const { date, departmentId } = req.query;
		if (!date) {
			return res.status(400).json({ message: 'date is required (YYYY-MM-DD)' });
		}

		const query = { role: 'employee' };
		if (departmentId) {
			query.department = departmentId;
		}

		const employees = await User.find(query)
			.populate('department')
			.select('-passwordHash')
			.sort({ name: 1 });

		const results = employees.map((emp) => {
			const record = (emp.attendance || []).find((a) => a.date === date);
			return {
				id: emp._id,
				name: emp.name,
				email: emp.email,
				department: emp.department,
				present: record ? !!record.present : null,
				status: record?.status ?? null,
				checkIn: record?.checkIn ?? '',
				checkOut: record?.checkOut ?? '',
				checkInLocation: record?.checkInLocation ?? null,
				checkOutLocation: record?.checkOutLocation ?? null,
			};
		});

		res.json({ date, employees: results });
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

router.patch('/attendance/:employeeId', adminAuth, async (req, res) => {
	try {
		const { employeeId } = req.params;
		const { date, present, status, checkIn, checkOut, checkInLocation, checkOutLocation } = req.body;
		if (!date) {
			return res.status(400).json({ message: 'date (YYYY-MM-DD) is required' });
		}

		const employee = await User.findById(employeeId).populate('department');
		if (!employee || employee.role !== 'employee') {
			return res.status(404).json({ message: 'Employee not found' });
		}

		const existingIndex = (employee.attendance || []).findIndex((a) => a.date === date);
		if (existingIndex >= 0) {
			if (typeof present === 'boolean') employee.attendance[existingIndex].present = present;
			if (status !== undefined) employee.attendance[existingIndex].status = status;
			if (checkIn !== undefined) employee.attendance[existingIndex].checkIn = checkIn;
			if (checkOut !== undefined) employee.attendance[existingIndex].checkOut = checkOut;
			if (checkInLocation !== undefined) employee.attendance[existingIndex].checkInLocation = checkInLocation;
			if (checkOutLocation !== undefined) employee.attendance[existingIndex].checkOutLocation = checkOutLocation;
		} else {
			employee.attendance.push({
				date,
				present: typeof present === 'boolean' ? present : false,
				status,
				checkIn: checkIn || '',
				checkOut: checkOut || '',
				checkInLocation: checkInLocation || undefined,
				checkOutLocation: checkOutLocation || undefined
			});
		}

		await employee.save();

		const record = employee.attendance.find((a) => a.date === date);
		return res.json({
			id: employee._id,
			name: employee.name,
			email: employee.email,
			department: employee.department,
			date,
			present: record ? !!record.present : null,
			status: record?.status ?? null,
			checkIn: record?.checkIn ?? '',
			checkOut: record?.checkOut ?? '',
			checkInLocation: record?.checkInLocation ?? null,
			checkOutLocation: record?.checkOutLocation ?? null,
		});
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});
// Get all departments
router.get('/departments', adminAuth, async (req, res) => {
	try {
		const departments = await Department.find().sort({ name: 1 });
		res.json(departments);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Create department
router.post('/departments', adminAuth, async (req, res) => {
	try {
		const { name, description } = req.body;
		
		const existingDept = await Department.findOne({ name });
		if (existingDept) {
			return res.status(400).json({ message: 'Department already exists' });
		}
		
		const department = new Department({ name, description });
		await department.save();
		
		res.status(201).json(department);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Update department
router.put('/departments/:id', adminAuth, async (req, res) => {
	try {
		const { id } = req.params;
		const { name, description } = req.body;
		
		// Check if department exists
		const department = await Department.findById(id);
		if (!department) {
			return res.status(404).json({ message: 'Department not found' });
		}
		
		// Check if new name already exists (excluding current department)
		const existingDept = await Department.findOne({ name, _id: { $ne: id } });
		if (existingDept) {
			return res.status(400).json({ message: 'Department name already exists' });
		}
		
		// Update department
		department.name = name;
		department.description = description;
		await department.save();
		
		res.json(department);
	} catch (error) {
		console.error('Update department error:', error);
		res.status(500).json({ message: 'Server error' });
	}
});

// Delete department
router.delete('/departments/:id', adminAuth, async (req, res) => {
	try {
		const { id } = req.params;
		
		// Check if department exists
		const department = await Department.findById(id);
		if (!department) {
			return res.status(404).json({ message: 'Department not found' });
		}
		
		// Check if department has employees
		const employeesInDept = await User.countDocuments({ department: id });
		if (employeesInDept > 0) {
			return res.status(400).json({ 
				message: `Cannot delete department with ${employeesInDept} employee(s). Please reassign or delete employees first.` 
			});
		}
		
		await Department.findByIdAndDelete(id);
		res.json({ message: 'Department deleted successfully' });
	} catch (error) {
		console.error('Delete department error:', error);
		res.status(500).json({ message: 'Server error' });
	}
});

// Get all employees (legacy - employees only)
router.get('/employees', adminAuth, async (req, res) => {
	try {
		const employees = await User.find({ role: 'employee' })
			.populate('department')
			.select('-passwordHash')
			.sort({ name: 1 });
		
		res.json(employees);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Create employee (legacy - employee only)
router.post('/employees', adminAuth, async (req, res) => {
	try {
		const { name, username, password, department, salaryPerDay } = req.body;
		
		const existingUser = await User.findOne({ username });
		if (existingUser) {
			return res.status(400).json({ message: 'Employee already exists' });
		}
		
		const passwordHash = await bcrypt.hash(password, 12);
		
		const employee = new User({
			name,
			username,
			passwordHash,
			role: 'employee',
			department,
			salaryPerDay: salaryPerDay || 0
		});
		
		await employee.save();
		
		const savedEmployee = await User.findById(employee._id)
			.populate('department')
			.select('-passwordHash');
		
		res.status(201).json(savedEmployee);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Delete employee (legacy - employee only)
router.delete('/employees/:id', adminAuth, async (req, res) => {
	try {
		const { id } = req.params;
		
		const employee = await User.findById(id);
		if (!employee) {
			return res.status(404).json({ message: 'Employee not found' });
		}
		
		if (employee.role !== 'employee') {
			return res.status(400).json({ message: 'Can only delete employees' });
		}
		
		// Delete associated leave requests
		await Leave.deleteMany({ employee: id });
		
		// Delete the employee
		await User.findByIdAndDelete(id);
		
		res.json({ message: 'Employee deleted successfully' });
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Unified user management endpoints (admins + employees)
router.get('/users', adminAuth, async (req, res) => {
	try {
		const users = await User.find()
			.populate('department')
			.select('-passwordHash')
			.sort({ name: 1 });
		res.json(users);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

router.post('/users', adminAuth, async (req, res) => {
	try {
    const { name, username, password, department, role } = req.body;
		if (!name || !username || !password || !role || !department) {
			return res.status(400).json({ message: 'name, username, password, role and department are required' });
		}
		if (!['admin', 'employee'].includes(role)) {
			return res.status(400).json({ message: 'Invalid role' });
		}
    // Validate and verify department exists
    if (!mongoose.Types.ObjectId.isValid(department)) {
      return res.status(400).json({ message: 'Invalid department' });
    }
    const deptExists = await Department.findById(department);
    if (!deptExists) {
      return res.status(400).json({ message: 'Invalid department' });
    }

		const existingUser = await User.findOne({ username });
		if (existingUser) {
			return res.status(400).json({ message: 'User already exists' });
		}

		const passwordHash = await bcrypt.hash(password, 12);

		const user = new User({
			name,
			username,
			passwordHash,
			role,
      department
		});

		await user.save();

		const saved = await User.findById(user._id)
			.populate('department')
			.select('-passwordHash');
		res.status(201).json(saved);
	} catch (error) {
    // Map common DB errors to friendly responses
    if (error?.code === 11000) {
      return res.status(400).json({ message: 'User already exists' });
    }
    if (error?.name === 'CastError') {
      return res.status(400).json({ message: 'Invalid data' });
    }
    console.error('Create user error:', error);
		res.status(500).json({ message: 'Server error', error: error.message });
	}
});

router.put('/users/:id', adminAuth, async (req, res) => {
	try {
		const { id } = req.params;
    const { name, username, password, department, role } = req.body;

		const user = await User.findById(id);
		if (!user) {
			return res.status(404).json({ message: 'User not found' });
		}

		if (username && username !== user.username) {
			const exists = await User.findOne({ username });
			if (exists) {
				return res.status(400).json({ message: 'Username already in use' });
			}
		}

		if (role && !['admin', 'employee'].includes(role)) {
			return res.status(400).json({ message: 'Invalid role' });
		}

		// Apply updates
		if (name !== undefined) user.name = name;
		if (username !== undefined) user.username = username;
		if (role !== undefined) user.role = role;

		if (password) {
			user.passwordHash = await bcrypt.hash(password, 12);
		}

    // Update department for both roles
    if (department !== undefined) {
      if (!mongoose.Types.ObjectId.isValid(department)) {
        return res.status(400).json({ message: 'Invalid department' });
      }
      const deptExists = await Department.findById(department);
      if (!deptExists) {
        return res.status(400).json({ message: 'Invalid department' });
      }
      user.department = department;
    }

		await user.save();
		const saved = await User.findById(user._id).populate('department').select('-passwordHash');
		return res.json(saved);
	} catch (error) {
		return res.status(500).json({ message: 'Server error', error: error.message });
	}
});

router.delete('/users/:id', adminAuth, async (req, res) => {
	try {
		const { id } = req.params;
		if (req.user._id.toString() === id) {
			return res.status(400).json({ message: 'You cannot delete your own account' });
		}
		const user = await User.findById(id);
		if (!user) {
			return res.status(404).json({ message: 'User not found' });
		}

		// Prevent deleting the seeded/main admin and ensure at least one admin remains
		if (user.role === 'admin') {
			// Identify the main admin by email from seed
			const mainAdminEmail = 'admin@gmail.com';
			if (user.email === mainAdminEmail) {
				return res.status(400).json({ message: 'The primary admin account cannot be deleted' });
			}
			const adminCount = await User.countDocuments({ role: 'admin' });
			if (adminCount <= 1) {
				return res.status(400).json({ message: 'At least one admin must remain in the system' });
			}
		}
		if (user.role === 'employee') {
			await Leave.deleteMany({ employee: id });
		}
		await User.findByIdAndDelete(id);
		res.json({ message: 'User deleted successfully' });
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Get all leave requests
router.get('/leaves', adminAuth, async (req, res) => {
	try {
		const leaves = await Leave.find()
			.populate('employee', 'name email department')
			.populate('approvedBy', 'name')
			.sort({ createdAt: -1 });
		
		res.json(leaves);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Approve/Reject leave
router.patch('/leaves/:id', adminAuth, async (req, res) => {
	try {
		const { id } = req.params;
		const { status } = req.body;
		
		const leave = await Leave.findById(id);
		if (!leave) {
			return res.status(404).json({ message: 'Leave request not found' });
		}
		
		leave.status = status;
		leave.approvedBy = req.user._id;
		leave.approvedAt = new Date();
		
		await leave.save();
		
		const updatedLeave = await Leave.findById(id)
			.populate('employee', 'name email department')
			.populate('approvedBy', 'name');
		
		res.json(updatedLeave);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}

});

// Auto-fill leave updates
router.post('/leaves/autofill', adminAuth, async (req, res) => {
	try {
		const { startDate, endDate } = req.body;
		
		// Get all approved leaves in date range
		const leaves = await Leave.find({
			startDate: { $lte: endDate },
			endDate: { $gte: startDate },
			status: 'approved'
		}).populate('employee');
		
		// Update attendance records for employees on leave
		for (const leave of leaves) {
			const employee = leave.employee;
			const start = new Date(leave.startDate);
			const end = new Date(leave.endDate);
			
			for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
				const dateStr = d.toISOString().split('T')[0];
				
				// Check if date is within requested range
				if (dateStr >= startDate && dateStr <= endDate) {
					// Remove existing attendance record for this date
					employee.attendance = employee.attendance.filter(a => a.date !== dateStr);
					
					// Add new attendance record marking as absent
					employee.attendance.push({
						date: dateStr,
						present: false
					});
				}
			}
			
			await employee.save();
		}
		
		res.json({ message: 'Leave updates applied successfully', updatedLeaves: leaves.length });
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Calculate salary for date range
router.post('/salary/calculate', adminAuth, async (req, res) => {
	try {
		const { employeeId, startDate, endDate } = req.body;
		
		const employee = await User.findById(employeeId);
		if (!employee) {
			return res.status(404).json({ message: 'Employee not found' });
		}
		
		const salaryData = calculateSalary(
			employee.attendance,
			employee.salaryPerDay,
			startDate,
			endDate
		);
		
		res.json(salaryData);
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// Get dashboard overview
router.get('/dashboard', adminAuth, async (req, res) => {
	try {
		const totalEmployees = await User.countDocuments({ role: 'employee' });
		const totalDepartments = await Department.countDocuments();
		const pendingLeaves = await Leave.countDocuments({ status: 'pending' });
		const approvedLeaves = await Leave.countDocuments({ status: 'approved' });
		
		// Get recent leaves
		const recentLeaves = await Leave.find()
			.populate('employee', 'name')
			.sort({ createdAt: -1 })
			.limit(5);
		
		// Get department stats
		const departmentStats = await User.aggregate([
			{ $match: { role: 'employee' } },
			{ $group: { _id: '$department', count: { $sum: 1 } } },
			{ $lookup: { from: 'departments', localField: '_id', foreignField: '_id', as: 'deptInfo' } },
			{ $unwind: '$deptInfo' },
			{ $project: { name: '$deptInfo.name', count: 1 } }
		]);
		
		res.json({
			totalEmployees,
			totalDepartments,
			pendingLeaves,
			approvedLeaves,
			recentLeaves,
			departmentStats
		});
	} catch (error) {
		res.status(500).json({ message: 'Server error' });
	}
});

// List all EODs (filterable)
router.get('/eods', adminAuth, async (req, res) => {
  try {
    const { date, startDate, endDate, employeeId } = req.query;
    const query = {};
    if (employeeId) query.employee = employeeId;
    if (date) query.date = date;
    if (startDate && endDate) query.date = { $gte: startDate, $lte: endDate };

    const eods = await Eod.find(query)
      .sort({ date: -1, createdAt: -1 })
      .populate('employee', 'name email department')
      .exec();
    return res.json(eods);
  } catch (error) {
    return res.status(500).json({ message: 'Server error' });
  }
});

// Geofence Location Management
router.get('/geofence-locations', adminAuth, async (req, res) => {
  try {
    const locations = await GeofenceLocation.find({ isActive: true })
      .sort({ name: 1 });
    res.json(locations);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/geofence-locations', adminAuth, async (req, res) => {
  try {
    const { name, latitude, longitude, radius, isActive, description, address } = req.body;
    
    if (!name || latitude === undefined || longitude === undefined) {
      return res.status(400).json({ message: 'Name, latitude, and longitude are required' });
    }

    const location = new GeofenceLocation({
      name,
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      radius: parseInt(radius) || 200,
      isActive: isActive !== false,
      description: description || '',
      address: address || ''
    });

    await location.save();
    res.status(201).json(location);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/geofence-locations/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, latitude, longitude, radius, isActive, description, address } = req.body;

    const location = await GeofenceLocation.findById(id);
    if (!location) {
      return res.status(404).json({ message: 'Location not found' });
    }

    location.name = name || location.name;
    location.latitude = latitude !== undefined ? parseFloat(latitude) : location.latitude;
    location.longitude = longitude !== undefined ? parseFloat(longitude) : location.longitude;
    location.radius = radius !== undefined ? parseInt(radius) : location.radius;
    location.isActive = isActive !== undefined ? isActive : location.isActive;
    location.description = description !== undefined ? description : location.description;
    location.address = address !== undefined ? address : location.address;

    await location.save();
    res.json(location);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

router.delete('/geofence-locations/:id', adminAuth, async (req, res) => {
  try {
    const { id } = req.params;
    
    const location = await GeofenceLocation.findById(id);
    if (!location) {
      return res.status(404).json({ message: 'Location not found' });
    }

    await GeofenceLocation.findByIdAndDelete(id);
    res.json({ message: 'Location deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Validate location against geofence
router.post('/validate-location', adminAuth, async (req, res) => {
  try {
    const { latitude, longitude } = req.body;
    
    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({ message: 'Latitude and longitude are required' });
    }

    const locations = await GeofenceLocation.find({ isActive: true });
    const results = [];

    for (const location of locations) {
      const distance = calculateDistance(
        parseFloat(latitude),
        parseFloat(longitude),
        location.latitude,
        location.longitude
      );
      
      results.push({
        locationId: location._id,
        locationName: location.name,
        distance: Math.round(distance),
        isWithinRadius: distance <= location.radius,
        radius: location.radius
      });
    }

    const isWithinAnyGeofence = results.some(result => result.isWithinRadius);
    
    res.json({
      isWithinGeofence: isWithinAnyGeofence,
      locations: results
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Helper function to calculate distance between two coordinates
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c; // Distance in meters
}

export default router;
