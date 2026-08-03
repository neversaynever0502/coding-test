import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose'

const AdminSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    // 只存 bcrypt hash，永遠不存明碼
    passwordHash: {
      type: String,
      required: true,
      // 查詢時預設不撈出來，要用得明確寫 .select('+passwordHash')
      select: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { versionKey: false }
)

export type Admin = InferSchemaType<typeof AdminSchema>

const AdminModel: Model<Admin> =
  (mongoose.models.Admin as Model<Admin>) ?? mongoose.model<Admin>('Admin', AdminSchema)

export default AdminModel
