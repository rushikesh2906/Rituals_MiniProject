import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { notFound } from '../utils/errors.js';

const GRIDFS_BUCKET = 'ritualsImages';

function getBucket() {
  if (!mongoose.connection.db) {
    throw new Error('MongoDB must be connected before accessing uploaded images.');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: GRIDFS_BUCKET });
}

export const uploadService = {
  async saveImage(file, tenantId) {
    const id = new mongoose.Types.ObjectId();
    const extension = file.mimetype === 'image/jpeg' ? 'jpg' : file.mimetype.split('/')[1];
    const filename = `${crypto.randomUUID()}.${extension}`;
    const stream = getBucket().openUploadStreamWithId(id, filename, {
      metadata: { tenantId, contentType: file.mimetype },
    });

    await new Promise((resolve, reject) => {
      stream.once('error', reject);
      stream.once('finish', resolve);
      stream.end(file.buffer);
    });

    return { id: id.toString(), filename, size: file.size, contentType: file.mimetype };
  },

  async findImage(fileId) {
    if (!mongoose.Types.ObjectId.isValid(fileId)) {
      throw notFound('Image not found.');
    }
    const files = await getBucket()
      .find({ _id: new mongoose.Types.ObjectId(fileId) })
      .limit(1)
      .toArray();
    if (files.length === 0) throw notFound('Image not found.');
    return files[0];
  },

  openImageStream(fileId) {
    return getBucket().openDownloadStream(new mongoose.Types.ObjectId(fileId));
  },
};
