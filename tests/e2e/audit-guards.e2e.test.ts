/**
 * E2E / Unit Guardrails Test: Pets, Shop Stock & Validation Guards (AUDIT)
 */

import test from 'node:test';
import assert from 'node:assert';
import { AddPetSchema } from '../../packages/validation/src/pets.ts';
import {
  cancelShopOrder,
  createShopOrder,
  getProductById,
  MOCK_SHOP_PRODUCTS,
} from '../../packages/api/src/shop/index.ts';

test('Audit Guards: Pet birthdate & photo URL validation', () => {
  const tomorrow = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);

  const futureRes = AddPetSchema.safeParse({
    name: 'Milo',
    species: 'dog',
    date_of_birth: tomorrow,
  });
  assert.strictEqual(futureRes.success, false, 'Future birthdate must be rejected');

  const xssUrlRes = AddPetSchema.safeParse({
    name: 'Milo',
    species: 'dog',
    photo_url: 'javascript:alert(1)',
  });
  assert.strictEqual(xssUrlRes.success, false, 'javascript: photo URL must be rejected');

  const validRes = AddPetSchema.safeParse({
    name: 'Milo',
    species: 'dog',
    date_of_birth: '2024-01-10',
    weight_kg: 4.5,
    photo_url: 'https://example.com/milo.jpg',
  });
  assert.strictEqual(validRes.success, true, 'Valid pet payload must pass');
});

test('Audit Guards: Shop order rejects over-stock and updates stock safely', async () => {
  const target = MOCK_SHOP_PRODUCTS[0]!;
  const initialStock = target.stock;

  await assert.rejects(
    () =>
      createShopOrder(null, {
        provider_id: target.provider_id,
        shipping_address: 'House 12, Dhanmondi, Dhaka',
        phone: '01711000111',
        items: [{ product_id: target.id, quantity: initialStock + 5 }],
        payment_method: 'cash',
        delivery_fee: 60,
      }),
    /Insufficient stock/
  );

  await assert.rejects(
    () =>
      createShopOrder(null, {
        provider_id: target.provider_id,
        shipping_address: 'House 12, Dhanmondi, Dhaka',
        phone: '01711000111',
        items: [
          { product_id: target.id, quantity: Math.ceil(initialStock / 2) + 1 },
          { product_id: target.id, quantity: Math.ceil(initialStock / 2) + 1 },
        ],
        payment_method: 'cash',
        delivery_fee: 60,
      }),
    /Insufficient stock/
  );

  const order = await createShopOrder(null, {
    provider_id: target.provider_id,
    shipping_address: 'House 12, Dhanmondi, Dhaka',
    phone: '01711000111',
    items: [{ product_id: target.id, quantity: 1 }],
    payment_method: 'cash',
    delivery_fee: 60,
  });

  assert.strictEqual(order.success, true);
  assert.match(order.order_id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  const afterOrder = await getProductById(null, target.id);
  assert.strictEqual(afterOrder?.stock, initialStock - 1);
  // Restore mock stock via cancellation
  await cancelShopOrder(null, order.order_id, 'Test cleanup');
  const afterCancel = await getProductById(null, target.id);
  assert.strictEqual(afterCancel?.stock, initialStock);
});
