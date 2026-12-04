import React, { useMemo, useState } from 'react';
import { useRituals } from '../../store/ritualsStore';
import { formatIstTime, formatPaise } from '../../utils/money';

export const ManagerConsole: React.FC = () => {
  const {
    currentUser,
    restaurants,
    products,
    orders,
    managerTab,
    createProduct,
    updateProduct,
    markOrderPacked,
  } = useRituals();

  const myRestaurant = restaurants.find((r) => r.id === currentUser.restaurantId);
  const myProducts = useMemo(
    () => products.filter((p) => p.restaurantId === currentUser.restaurantId),
    [products, currentUser.restaurantId]
  );
  const myOrders = useMemo(
    () => orders.filter((o) => o.restaurantId === currentUser.restaurantId),
    [orders, currentUser.restaurantId]
  );

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPriceRupees, setNewPriceRupees] = useState('50');
  const [formMsg, setFormMsg] = useState('');
  const [orderActionMessage, setOrderActionMessage] = useState('');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState('');

  if (!myRestaurant) {
    return (
      <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 text-sm text-light-error">
        No restaurant assigned to this manager account.
      </div>
    );
  }

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const rupees = Number(newPriceRupees);
    const res = await createProduct(myRestaurant.id, newName, newDesc, Math.round(rupees * 100));
    if (res.ok) {
      setNewName('');
      setNewDesc('');
      setNewPriceRupees('50');
      setFormMsg('Menu item added.');
    } else {
      setFormMsg(res.error ?? 'Could not add item.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-light-secondary">
            Restaurant manager workspace
          </span>
          <h1 className="font-headline text-2xl sm:text-3xl font-bold text-light-on-surface">
            {myRestaurant.name}
          </h1>
        </div>
        {orderActionMessage && (
          <p className="rounded bg-light-error-container px-3 py-2 text-xs font-semibold text-light-error" role="alert">
            {orderActionMessage}
          </p>
        )}
        <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
          {myOrders.filter((o) => o.fulfillmentStatus === 'confirmed').length} awaiting pack
        </span>
      </div>

      {managerTab === 'orders' ? (
        <section aria-label="Consolidated restaurant orders" className="flex flex-col gap-4">
          {myOrders.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 text-sm text-light-on-surface-variant">
              No confirmed orders for {myRestaurant.name} yet.
            </div>
          ) : (
            myOrders.map((order) => {
              // FR-FUL-01: Consolidate summed quantities across all participants
              const summed = new Map<string, { name: string; qty: number }>();
              order.participants.forEach((p) => {
                p.items.forEach((it) => {
                  const prev = summed.get(it.productId);
                  if (prev) {
                    prev.qty += it.qty;
                  } else {
                    summed.set(it.productId, { name: it.name, qty: it.qty });
                  }
                });
              });

              return (
                <article
                  key={order.id}
                  className={`rounded-md bg-light-surface-container-lowest p-4 flex flex-col gap-3 ${
                    order.fulfillmentStatus === 'confirmed'
                      ? 'border border-light-primary shadow-sm'
                      : 'border border-light-outline-variant'
                  }`}
                >
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs text-light-on-surface-variant">
                        {order.orderCode} · {formatIstTime(order.createdAtMs)} ·{' '}
                        {order.participants.length} participant
                        {order.participants.length === 1 ? '' : 's'}
                      </span>
                      <h2 className="font-title text-base font-bold text-light-on-surface">
                        Drop point: {order.meetingPoint}
                      </h2>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container text-xs font-semibold capitalize">
                      {order.fulfillmentStatus}
                    </span>
                  </header>

                  <div className="rounded bg-light-surface-container-low p-3 flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-light-on-surface-variant">
                      Consolidated preparation list
                    </span>
                    {Array.from(summed.values()).map((line) => (
                      <div key={line.name} className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-light-on-surface">{line.name}</span>
                        <span className="font-mono font-bold text-light-primary tabular-nums">
                          × {line.qty}
                        </span>
                      </div>
                    ))}
                  </div>

                  {order.pendingAssignmentReason && (
                    <p className="text-xs font-semibold text-light-error">
                      {order.pendingAssignmentReason}. Admin can retry assignment.
                    </p>
                  )}

                  <footer className="flex items-center justify-between gap-3 pt-1">
                    <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
                      Frozen total: {formatPaise(order.totalOrderPaise)}
                    </span>
                    {order.fulfillmentStatus === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => {
                          void markOrderPacked(order.id).then((result) => {
                            setOrderActionMessage(result.ok ? '' : result.error ?? 'Could not update order.');
                          });
                        }}
                        className="px-4 py-2 rounded bg-light-primary text-light-on-primary text-xs font-semibold hover:bg-light-primary-container transition-colors"
                      >
                        Mark order packed
                      </button>
                    )}
                  </footer>
                </article>
              );
            })
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Catalog List */}
          <section aria-label="Restaurant catalog" className="lg:col-span-7 flex flex-col gap-3">
            {myProducts.map((product) => (
              <article
                key={product.id}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-title text-base font-semibold text-light-on-surface">
                      {product.name}
                    </h2>
                    <span
                      className={`text-xs font-semibold ${
                        product.active ? 'text-light-secondary' : 'text-light-error'
                      }`}
                    >
                      · {product.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="text-xs text-light-on-surface-variant mt-0.5">
                    {product.description}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {editingPriceId === product.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const val = Number(priceDraft);
                        if (val > 0) {
                          void updateProduct(product.id, { pricePaise: Math.round(val * 100) }).then((result) => {
                            setFormMsg(result.ok ? 'Price updated.' : result.error ?? 'Could not update price.');
                          });
                        }
                        setEditingPriceId(null);
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={priceDraft}
                        onChange={(e) => setPriceDraft(e.target.value)}
                        className="w-20 rounded border border-light-outline-variant px-2 py-1 text-xs font-mono"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-xs font-semibold"
                      >
                        Save
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPriceId(product.id);
                        setPriceDraft(String(product.pricePaise / 100));
                      }}
                      className="font-mono text-sm font-semibold px-2.5 py-1 rounded bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container tabular-nums"
                      title="Edit price"
                    >
                      {formatPaise(product.pricePaise)}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      void updateProduct(product.id, { active: !product.active }).then((result) => {
                        setFormMsg(result.ok ? 'Product status updated.' : result.error ?? 'Could not update product.');
                      });
                    }}
                    className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold text-light-on-surface hover:bg-light-surface-container-low"
                  >
                    {product.active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </article>
            ))}
          </section>

          {/* Add Product Form */}
          <aside className="lg:col-span-5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-3">
            <h2 className="font-headline text-lg font-bold text-light-on-surface">
              Add menu item
            </h2>
            <form onSubmit={handleCreateProduct} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="prod-name" className="text-xs font-semibold text-light-on-surface">
                  Item name
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Ginger Lemon Tea"
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="prod-desc" className="text-xs font-semibold text-light-on-surface">
                  Description
                </label>
                <input
                  id="prod-desc"
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Short preparation note"
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="prod-price" className="text-xs font-semibold text-light-on-surface">
                  Price (₹)
                </label>
                <input
                  id="prod-price"
                  type="number"
                  min="1"
                  required
                  value={newPriceRupees}
                  onChange={(e) => setNewPriceRupees(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm font-mono"
                />
              </div>
              {formMsg && <p className="text-xs font-semibold text-light-secondary">{formMsg}</p>}
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded bg-light-primary text-light-on-primary text-sm font-semibold hover:bg-light-primary-container"
              >
                Add to catalog
              </button>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
};
