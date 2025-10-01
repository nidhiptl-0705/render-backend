import mongoose from 'mongoose';

const EodSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    content: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

EodSchema.index({ employee: 1, date: 1 }, { unique: true });

const Eod = mongoose.model('Eod', EodSchema);
export default Eod;


