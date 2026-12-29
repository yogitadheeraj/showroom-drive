import { describe, expect, it, vi } from 'vitest';
import { syncOptionalExternalIdIndexes } from './externalIdIndexes.js';
import { Plant, PLANT_EXTERNAL_ID_INDEX } from './Plant.js';
import { SalesOffice, SALES_OFFICE_EXTERNAL_ID_INDEX } from './SalesOffice.js';

describe('optional external ID indexes', () => {
  it.each([
    [SalesOffice, 'externalSalesOfficeId', SALES_OFFICE_EXTERNAL_ID_INDEX],
    [Plant, 'externalPlantId', PLANT_EXTERNAL_ID_INDEX],
  ] as const)('only enforces uniqueness for string %s values', (model, field, indexName) => {
    const index = model.schema.indexes().find(([, options]) => options.name === indexName);

    expect(index).toEqual([
      { [field]: 1 },
      expect.objectContaining({
        unique: true,
        partialFilterExpression: { [field]: { $type: 'string' } },
      }),
    ]);
    expect((model.schema as { path: (name: string) => { options?: { default?: unknown } } }).path(field).options?.default).toBeUndefined();
  });

  it('omits blank external IDs instead of storing null', () => {
    const office = new SalesOffice({ externalSalesOfficeId: '  ' });
    const plant = new Plant({ externalPlantId: null });

    expect(office.toObject()).not.toHaveProperty('externalSalesOfficeId');
    expect(plant.toObject()).not.toHaveProperty('externalPlantId');
  });

  it('replaces legacy null-indexed unique indexes without deleting documents', async () => {
    const officeCollection = {
      indexes: vi.fn().mockResolvedValue([
        { name: '_id_', key: { _id: 1 } },
        { name: 'externalSalesOfficeId_1', key: { externalSalesOfficeId: 1 }, unique: true, sparse: true },
      ]),
      dropIndex: vi.fn().mockResolvedValue(undefined),
    };
    const plantCollection = {
      indexes: vi.fn().mockResolvedValue([
        { name: PLANT_EXTERNAL_ID_INDEX, key: { externalPlantId: 1 }, partialFilterExpression: { externalPlantId: { $type: 'string' } } },
      ]),
      dropIndex: vi.fn().mockResolvedValue(undefined),
    };
    vi.spyOn(SalesOffice, 'collection', 'get').mockReturnValue(officeCollection as never);
    vi.spyOn(Plant, 'collection', 'get').mockReturnValue(plantCollection as never);
    const officeUpdate = vi.spyOn(SalesOffice, 'updateMany').mockResolvedValue({} as never);
    const plantUpdate = vi.spyOn(Plant, 'updateMany').mockResolvedValue({} as never);
    const officeCreate = vi.spyOn(SalesOffice, 'createIndexes').mockResolvedValue(undefined as never);
    const plantCreate = vi.spyOn(Plant, 'createIndexes').mockResolvedValue(undefined as never);

    await syncOptionalExternalIdIndexes();

    expect(officeCollection.dropIndex).toHaveBeenCalledWith('externalSalesOfficeId_1');
    expect(plantCollection.dropIndex).not.toHaveBeenCalled();
    expect(officeUpdate).toHaveBeenCalledWith(
      { externalSalesOfficeId: null },
      { $unset: { externalSalesOfficeId: '' } },
    );
    expect(plantUpdate).toHaveBeenCalledWith({ externalPlantId: null }, { $unset: { externalPlantId: '' } });
    expect(officeCreate).toHaveBeenCalled();
    expect(plantCreate).toHaveBeenCalled();
  });
});
