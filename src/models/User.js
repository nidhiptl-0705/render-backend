import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
	{
		name: { type: String, required: true },
		username: { type: String, required: true, unique: true },
		email: { type: String, unique: true, sparse: true },
		passwordHash: { type: String, required: true },
		role: { type: String, enum: ['admin', 'employee'], default: 'employee' },
		department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
		salaryPerDay: { type: Number, default: 0 },
		attendance: [
			{
				date: { type: String, required: true }, // YYYY-MM-DD
				present: { type: Boolean, default: false },
				// Optional detailed fields for time tracking and richer status
				checkIn: { type: String, default: '' }, // e.g. "09:00"
				checkOut: { type: String, default: '' }, // e.g. "18:00"
				checkInLocation: {
					latitude: { type: Number, default: null },
					longitude: { type: Number, default: null },
					accuracyMeters: { type: Number, default: null },
					label: { type: String, default: '' }
				},
				checkOutLocation: {
					latitude: { type: Number, default: null },
					longitude: { type: Number, default: null },
					accuracyMeters: { type: Number, default: null },
					label: { type: String, default: '' }
				},
				status: {
					type: String,
					enum: ['present', 'absent', 'half-day', 'holiday', 'leave'],
					default: undefined
				},
			},
		],
	},
	{ timestamps: true }
);

export default mongoose.model('User', userSchema);
