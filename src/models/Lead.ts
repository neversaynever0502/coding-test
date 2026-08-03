import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose'

const LeadSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    answers: {
      type: [String],
      default: [],
    },
    // 分析全文
    result: {
      type: String,
      default: '',
    },
    // 風格代號
    resultType: {
      type: String,
      default: '',
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
)

export type Lead = InferSchemaType<typeof LeadSchema>

// Reuse the compiled model across hot reloads — re-registering throws OverwriteModelError.
const LeadModel: Model<Lead> =
  (mongoose.models.Lead as Model<Lead>) ??
  mongoose.model<Lead>('Lead', LeadSchema)

export default LeadModel
