import mongoose, { Schema, Document } from 'mongoose';
import { getNextSequenceValue } from './Counter.js';

export interface IUser extends Document {
  id: number;
  email: string;
  pending_email?: string | null;
  hashed_password: string;
  name?: string | null;
  is_verified: boolean;
  verification_token?: string | null;
  created_at: Date;
}

const UserSchema: Schema = new Schema({
  id: { type: Number, unique: true, index: true },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    index: true,
  },
  pending_email: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    lowercase: true,
    index: true,
  },
  hashed_password: { type: String, required: true },
  name: { type: String, default: null },
  is_verified: { type: Boolean, default: false },
  verification_token: { type: String, unique: true, sparse: true, index: true },
  created_at: { type: Date, default: Date.now },
});

UserSchema.pre<IUser>('save', async function (next) {
  if (this.isNew && this.id === undefined) {
    try {
      this.id = await getNextSequenceValue('userId');
    } catch (err: any) {
      return next(err);
    }
  }
  next();
});

export const User = mongoose.model<IUser>('User', UserSchema);
