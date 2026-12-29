import mongoose, { Document, Schema } from 'mongoose';
import { normalizeOptionalExternalId } from './externalId.js';

export const SALES_OFFICE_EXTERNAL_ID_INDEX = 'externalSalesOfficeId_unique_string';

export interface ISalesOffice extends Document {
  id: string;
  orgId: string;
  businessUnitId: string;
  salesOfficeCode: string;
  externalSalesOfficeId?: string;
  name: string;
  isActive: boolean;
  created_at: string;
  updated_at: string;
}

const SalesOfficeSchema = new Schema<ISalesOffice>(
  {
    id: { type: String, required: true, unique: true, index: true },
    orgId: { type: String, required: true, index: true },
    businessUnitId: { type: String, required: true, index: true },
    salesOfficeCode: { type: String, required: true, unique: true, index: true },
    externalSalesOfficeId: { type: String, set: normalizeOptionalExternalId },
    name: { type: String, required: true },
    isActive: { type: Boolean, default: true, index: true },
    created_at: { type: String, default: () => new Date().toISOString() },
    updated_at: { type: String, default: () => new Date().toISOString() },
  },
  { versionKey: false, collection: 'sales_offices' },
);

SalesOfficeSchema.pre('save', function (next) {
  this.updated_at = new Date().toISOString();
  next();
});

SalesOfficeSchema.index({ orgId: 1, businessUnitId: 1 });
SalesOfficeSchema.index(
  { externalSalesOfficeId: 1 },
  {
    name: SALES_OFFICE_EXTERNAL_ID_INDEX,
    unique: true,
    partialFilterExpression: { externalSalesOfficeId: { $type: 'string' } },
  },
);

export const SalesOffice =
  (mongoose.models['SalesOffice'] as mongoose.Model<ISalesOffice>) ||
  mongoose.model<ISalesOffice>('SalesOffice', SalesOfficeSchema);
