import type { Model } from 'mongoose';
import { Plant } from './Plant.js';
import { SalesOffice } from './SalesOffice.js';

type IndexInfo = { name?: string; key?: Record<string, unknown>; partialFilterExpression?: unknown };

async function replaceLegacyNullableUniqueIndex(model: Model<any>, field: string) {
  const indexes = (await model.collection.indexes()) as IndexInfo[];
  const legacyIndexes = indexes.filter((index) => {
    const keys = Object.keys(index.key ?? {});
    return index.name !== '_id_' && keys.length === 1 && keys[0] === field && !index.partialFilterExpression;
  });

  for (const index of legacyIndexes) {
    if (index.name) await model.collection.dropIndex(index.name);
  }

  await model.updateMany({ [field]: null }, { $unset: { [field]: '' } });
  await model.createIndexes();
}

export async function syncOptionalExternalIdIndexes() {
  await replaceLegacyNullableUniqueIndex(SalesOffice, 'externalSalesOfficeId');
  await replaceLegacyNullableUniqueIndex(Plant, 'externalPlantId');
}
