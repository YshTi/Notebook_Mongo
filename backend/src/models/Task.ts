import mongoose, { Schema, Document } from "mongoose";
import { getNextSequenceValue } from "./Counter.js";

export interface ITask extends Document {
  id: number;
  user_id: number | null;
  title: string;
  description?: string | null;
  is_done: boolean;
  priority: number;
  is_urgent: boolean;
  completed_at?: Date | null;
  deadline?: Date | null;
  created_at: Date;
  updated_at: Date;
}

const TaskSchema: Schema = new Schema({
  id: { type: Number, unique: true, index: true },
  user_id: { type: Number, default: null, index: true },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200,
    index: true,
  },
  description: { type: String, default: null, maxlength: 5000 },
  is_done: { type: Boolean, default: false, index: true },
  priority: {
    type: Number,
    default: 5,
    min: 1,
    max: 10,
    index: true,
  },
  is_urgent: { type: Boolean, default: false, index: true },
  completed_at: { type: Date, default: null, index: true },
  deadline: { type: Date, default: null, index: true },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

TaskSchema.pre<ITask>("save", async function (next) {
  if (this.isNew && this.id === undefined) {
    try {
      this.id = await getNextSequenceValue("taskId");
    } catch (err: any) {
      return next(err);
    }
  }
  this.updated_at = new Date();
  next();
});

export const Task = mongoose.model<ITask>("Task", TaskSchema);
