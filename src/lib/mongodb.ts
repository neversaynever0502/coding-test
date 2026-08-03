import mongoose, { type Mongoose } from 'mongoose'

const MONGODB_URI = process.env.MONGODB_URI

if (!MONGODB_URI) {
  throw new Error('Missing MONGODB_URI in .env.local')
}

/**
 * Next.js hot-reloads modules in dev, which would otherwise create a new
 * connection on every reload and exhaust the connection pool. Cache the
 * connection (and the in-flight promise) on globalThis so it survives reloads.
 */
type MongooseCache = {
  conn: Mongoose | null
  promise: Promise<Mongoose> | null
}

const globalWithMongoose = globalThis as typeof globalThis & {
  _mongoose?: MongooseCache
}

const cached: MongooseCache = (globalWithMongoose._mongoose ??= {
  conn: null,
  promise: null,
})

export async function connectDB(): Promise<Mongoose> {
  if (cached.conn) {
    return cached.conn
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI!, {
      bufferCommands: false,
    })
  }

  try {
    cached.conn = await cached.promise
  } catch (error) {
    // Reset so the next call can retry instead of reusing a rejected promise.
    cached.promise = null
    throw error
  }

  return cached.conn
}

export default connectDB
