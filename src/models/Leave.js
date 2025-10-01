import mongoose from 'mongoose';

const leaveSchema = new mongoose.Schema(
	{
		employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
		leaveType: { type: String, enum: ['sick', 'vacation', 'personal', 'maternity', 'paternity', 'casual', 'annual'], required: true },
		startDate: { type: String, required: true }, // YYYY-MM-DD
		endDate: { type: String, required: true }, // YYYY-MM-DD
		reason: { type: String, required: true },
		status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
		approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
		approvedAt: { type: Date },
	},
	{ timestamps: true }
);

export default mongoose.model('Leave', leaveSchema);
