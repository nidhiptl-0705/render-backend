import mongoose from 'mongoose';

const geofenceLocationSchema = new mongoose.Schema(
  {
    name: { 
      type: String, 
      required: true,
      trim: true
    },
    latitude: { 
      type: Number, 
      required: true,
      min: -90,
      max: 90
    },
    longitude: { 
      type: Number, 
      required: true,
      min: -180,
      max: 180
    },
    radius: { 
      type: Number, 
      required: true,
      min: 50,
      max: 1000,
      default: 200
    },
    isActive: { 
      type: Boolean, 
      default: true 
    },
    description: {
      type: String,
      default: ''
    },
    address: {
      type: String,
      default: ''
    }
  },
  { timestamps: true }
);

// Index for geospatial queries
geofenceLocationSchema.index({ latitude: 1, longitude: 1 });

export default mongoose.model('GeofenceLocation', geofenceLocationSchema);
