import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import User from './src/models/User.js';
import Department from './src/models/Department.js';
import GeofenceLocation from './src/models/GeofenceLocation.js';

dotenv.config();

const seedDatabase = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/ats');
    console.log('Connected to MongoDB');

    // Clear existing data
    await User.deleteMany({});
    await Department.deleteMany({});
    await GeofenceLocation.deleteMany({});
    console.log('Cleared existing data');

    // Create a default department
    const defaultDept = new Department({
      name: 'IT Department',
      description: 'Information Technology Department'
    });
    await defaultDept.save();
    console.log('Created default department:', defaultDept.name);

    // Create admin user
    const adminPassword = await bcrypt.hash('admin123', 12);
    const adminUser = new User({
      name: 'Admin User',
      username: 'admin',
      email: 'admin@gmail.com',
      passwordHash: adminPassword,
      role: 'admin',
      department: defaultDept._id,
      salaryPerDay: 100
    });
    await adminUser.save();
    console.log('Created admin user:', adminUser.username);

    // Create a sample employee
    const employeePassword = await bcrypt.hash('employee123', 12);
    const employeeUser = new User({
      name: 'John Doe',
      username: 'employee',
      email: 'employee@gmail.com',
      passwordHash: employeePassword,
      role: 'employee',
      department: defaultDept._id,
      salaryPerDay: 80
    });
    await employeeUser.save();
    console.log('Created employee user:', employeeUser.username);

    // Create sample geofence locations
    const mainOffice = new GeofenceLocation({
      name: 'Main Office',
      latitude: 28.6139, // Delhi coordinates
      longitude: 77.2090,
      radius: 200,
      isActive: true,
      description: 'Main office building',
      address: 'New Delhi, India'
    });
    await mainOffice.save();
    console.log('Created geofence location:', mainOffice.name);

    const branchOffice = new GeofenceLocation({
      name: 'Branch Office',
      latitude: 28.6140,
      longitude: 77.2100,
      radius: 150,
      isActive: true,
      description: 'Branch office location',
      address: 'New Delhi, India'
    });
    await branchOffice.save();
    console.log('Created geofence location:', branchOffice.name);

    console.log('Database seeded successfully!');
    console.log('\nTest Credentials:');
    console.log('Admin - Username: admin, Password: admin123');
    console.log('Employee - Username: employee, Password: employee123');

  } catch (error) {
    console.error('Error seeding database:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
};

seedDatabase();
