import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Edit3,
  Eye,
  LogOut,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AdminDashboardStats,
  Order,
  OrderStatus,
  Product,
  ProductSpec,
  ProductType,
} from '../types/store';
import {
  checkAdminSession,
  createAdminProduct,
  deleteAdminProduct,
  fetchAdminDashboard,
  logoutAdmin,
  UnauthorizedError,
  updateAdminOrderStatus,
  updateAdminProduct,
  uploadAdminProductImage,
  type UpsertProductInput,
} from '../lib/api';
import { formatInr } from '../lib/catalog';
import { getColorSwatchStyle } from '../lib/colors';
import { validateProductForm } from '../lib/validation';
import { ProductImage } from '../components/ProductImage';

interface AdminPageProps {
  onCatalogUpdated: () => void;
  onSessionExpired: () => void;
  onSignedOut: () => void;
}

const PRESET_IMAGES = [
  { label: 'Raglan Tee', url: '/assets/aistudio/Front_1_c_11_cbe20f88.jpg' },
  { label: 'Tote Bag', url: '/assets/aistudio/Front_1_c_2_43576a67.jpg' },
];

export function AdminPage({ onCatalogUpdated, onSessionExpired, onSignedOut }: AdminPageProps) {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  const [activeTab, setActiveTab] = useState<'overview' | 'products' | 'orders'>('overview');
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Product Editor Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Accessories');
  const [prodType, setProdType] = useState<ProductType>('physical');
  const [prodPrice, setProdPrice] = useState('2500');
  const [prodComparePrice, setProdComparePrice] = useState('');
  const [prodStock, setProdStock] = useState('15');
  const [prodFeatured, setProdFeatured] = useState(true);
  const [prodDescription, setProdDescription] = useState('');
  const [prodImagesText, setProdImagesText] = useState(PRESET_IMAGES[0].url);
  const [prodTagsText, setProdTagsText] = useState('');
  const [prodSizesText, setProdSizesText] = useState('Standard, Large');
  const [prodColorsText, setProdColorsText] = useState('Matte Black, Silver');
  const [prodColorImages, setProdColorImages] = useState<Record<string, string>>({});
  const [prodPhoneModels, setProdPhoneModels] = useState<string[]>([]);
  const [prodSpecs, setProdSpecs] = useState<ProductSpec[]>([]);
  const [uploadingImageFor, setUploadingImageFor] = useState<string | null>(null);
  const [prodDigitalName, setProdDigitalName] = useState('');
  const [prodErrors, setProdErrors] = useState<Record<string, string>>({});
  const [savingProduct, setSavingProduct] = useState(false);

  // Order Detail Modal
  const [inspectedOrder, setInspectedOrder] = useState<Order | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoadingData(true);
    try {
      const data = await fetchAdminDashboard();
      setStats(data.stats);
      setProducts(data.products);
      setOrders(data.orders);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setAuthenticated(false);
        onSessionExpired();
        return;
      }
      setActionMessage(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoadingData(false);
    }
  }, [onSessionExpired]);

  useEffect(() => {
    let cancelled = false;
    checkAdminSession()
      .then((status) => {
        if (cancelled) return;
        if (!status.authenticated) {
          setAuthenticated(false);
          setAuthChecked(true);
          onSessionExpired();
          return;
        }
        setAuthenticated(true);
        setAuthChecked(true);
        void loadDashboard();
      })
      .catch(() => {
        if (cancelled) return;
        setAuthenticated(false);
        setAuthChecked(true);
        onSessionExpired();
      });
    return () => {
      cancelled = true;
    };
  }, [loadDashboard, onSessionExpired]);

  const handleLogout = async () => {
    await logoutAdmin().catch(() => undefined);
    setAuthenticated(false);
    setStats(null);
    onSignedOut();
  };

  const openNewProductModal = () => {
    setEditingId(null);
    setProdName('');
    setProdCategory('Apparel');
    setProdType('physical');
    setProdPrice('699');
    setProdComparePrice('899');
    setProdStock('50');
    setProdFeatured(true);
    setProdDescription('');
    setProdImagesText(PRESET_IMAGES[0].url);
    setProdTagsText('');
    setProdSizesText('XS, S, M, L, XL, XXL');
    setProdColorsText('Black, White');
    setProdColorImages({});
    setProdPhoneModels([]);
    setProdSpecs([]);
    setUploadingImageFor(null);
    setProdDigitalName('');
    setProdErrors({});
    setEditorOpen(true);
  };

  const openEditProductModal = (p: Product) => {
    setEditingId(p.id);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdType(p.productType);
    setProdPrice(String(p.priceInr));
    setProdComparePrice(p.compareAtPriceInr ? String(p.compareAtPriceInr) : '');
    setProdStock(String(p.stock));
    setProdFeatured(p.featured);
    setProdDescription(p.description);
    setProdImagesText(p.images.join('\n'));
    setProdTagsText((p.tags ?? []).join(', '));
    setProdSizesText((p.variants.sizes ?? []).join(', '));
    setProdColorsText((p.variants.colors ?? []).join(', '));
    setProdColorImages(p.variants.colorImages ? { ...p.variants.colorImages } : {});
    setProdPhoneModels(p.variants.phoneModels ? [...p.variants.phoneModels] : []);
    setProdSpecs(p.specs ?? []);
    setUploadingImageFor(null);
    setProdDigitalName(p.digitalAssetName ?? '');
    setProdErrors({});
    setEditorOpen(true);
  };

  const handleUploadColorImage = async (color: string, file: File | undefined) => {
    if (!file) return;
    setProdErrors((prev) => {
      const next = { ...prev };
      delete next.form;
      return next;
    });
    setUploadingImageFor(color);
    try {
      const url = await uploadAdminProductImage(file);
      setProdColorImages((prev) => ({
        ...prev,
        [color]: url,
      }));
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onSessionExpired();
        return;
      }
      setProdErrors((prev) => ({
        ...prev,
        form: err instanceof Error ? err.message : `Failed to upload image for ${color}.`,
      }));
    } finally {
      setUploadingImageFor(null);
    }
  };

  const handleUploadMainImage = async (file: File | undefined) => {
    if (!file) return;
    setProdErrors((prev) => {
      const next = { ...prev };
      delete next.form;
      return next;
    });
    setUploadingImageFor('__main__');
    try {
      const url = await uploadAdminProductImage(file);
      setProdImagesText(url);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onSessionExpired();
        return;
      }
      setProdErrors((prev) => ({
        ...prev,
        form: err instanceof Error ? err.message : 'Failed to upload product image.',
      }));
    } finally {
      setUploadingImageFor(null);
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    const images = prodImagesText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const sizes = prodSizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const colors = prodColorsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const tags = Array.from(
      new Set(
        prodTagsText
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      )
    );

    const priceInr = Number(prodPrice);
    const stock = Number(prodStock);

    const check = validateProductForm({
      name: prodName,
      category: prodCategory,
      productType: prodType,
      priceInr,
      stock,
      description: prodDescription,
      images,
    });

    setProdErrors(check.errors);
    if (!check.valid) return;

    const filteredColorImages: Record<string, string> = {};
    for (const color of colors) {
      const url = prodColorImages[color]?.trim();
      if (url) {
        filteredColorImages[color] = url;
      }
    }

    const payload: UpsertProductInput = {
      name: prodName,
      category: prodCategory,
      productType: prodType,
      priceInr,
      compareAtPriceInr: prodComparePrice ? Number(prodComparePrice) : null,
      stock,
      featured: prodFeatured,
      description: prodDescription,
      specs: prodSpecs,
      images,
      tags,
      variants: {
        ...(sizes.length > 0 ? { sizes } : {}),
        ...(colors.length > 0 ? { colors } : {}),
        ...(Object.keys(filteredColorImages).length > 0
          ? { colorImages: filteredColorImages }
          : {}),
        ...(prodPhoneModels.length > 0 ? { phoneModels: prodPhoneModels } : {}),
      },
      digitalAssetUrl: prodType === 'digital' ? null : null,
      digitalAssetName: prodType === 'digital' ? prodDigitalName || 'Digital-License.txt' : null,
    };

    setSavingProduct(true);
    try {
      if (editingId) {
        await updateAdminProduct(editingId, payload);
        setActionMessage(`Updated "${prodName}".`);
      } else {
        await createAdminProduct(payload);
        setActionMessage(`Added "${prodName}" to catalog.`);
      }
      setEditorOpen(false);
      await loadDashboard();
      onCatalogUpdated();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onSessionExpired();
        return;
      }
      setProdErrors({ form: err instanceof Error ? err.message : 'Unable to save product.' });
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    try {
      await deleteAdminProduct(product.id);
      setActionMessage(`Deleted "${product.name}".`);
      await loadDashboard();
      onCatalogUpdated();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onSessionExpired();
        return;
      }
      setActionMessage(err instanceof Error ? err.message : 'Could not delete product.');
    }
  };

  const handleOrderStatusChange = async (orderId: string, status: OrderStatus) => {
    try {
      const updated = await updateAdminOrderStatus(orderId, status);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      if (inspectedOrder?.id === updated.id) {
        setInspectedOrder(updated);
      }
      const dash = await fetchAdminDashboard();
      setStats(dash.stats);
      setActionMessage(`Order ${updated.orderNumber} marked as ${updated.status}.`);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onSessionExpired();
        return;
      }
      setActionMessage(err instanceof Error ? err.message : 'Could not update status.');
    }
  };

  if (!authChecked || !authenticated) {
    return (
      <div className="max-w-md mx-auto px-4 pt-20">
        <div className="h-64 bg-white border border-zinc-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  const filteredProducts = products.filter((p) =>
    `${p.name} ${p.category} ${p.productType}`
      .toLowerCase()
      .includes(productSearch.trim().toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-20 space-y-8">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900">
            Store Admin
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Manage products, track revenue, and update order fulfillment status.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center p-1 bg-zinc-100 rounded-lg" role="tablist">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'products', label: 'Products' },
                { id: 'orders', label: 'Orders' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="flex items-center justify-between px-4 py-3 rounded-lg bg-zinc-900 text-white text-xs">
          <span>{actionMessage}</span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            aria-label="Dismiss notification"
            className="text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs font-medium text-zinc-500">Total Sales</div>
              <div
                className="font-mono text-2xl font-semibold text-zinc-900 mt-2 tabular-nums"
                data-testid="admin-total-sales"
              >
                {stats ? formatInr(stats.totalSalesInr) : '—'}
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs font-medium text-zinc-500">Total Orders</div>
              <div
                className="font-mono text-2xl font-semibold text-zinc-900 mt-2 tabular-nums"
                data-testid="admin-total-orders"
              >
                {stats ? stats.totalOrders : '—'}
              </div>
              {stats && (
                <div className="text-xs text-zinc-500 mt-1 tabular-nums">
                  {stats.pendingOrders} pending fulfillment
                </div>
              )}
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs font-medium text-zinc-500">Average Order Value</div>
              <div className="font-mono text-2xl font-semibold text-zinc-900 mt-2 tabular-nums">
                {stats ? formatInr(stats.averageOrderValueInr) : '—'}
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <div className="text-xs font-medium text-zinc-500">Active Products</div>
              <div className="font-mono text-2xl font-semibold text-zinc-900 mt-2 tabular-nums">
                {stats ? stats.totalProducts : '—'}
              </div>
            </div>
          </div>

          <section className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-zinc-900">Top Products</h2>
              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className="text-xs font-medium text-blue-700 hover:text-blue-800"
              >
                Manage Inventory
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-500 uppercase">
                  <tr>
                    <th className="px-6 py-3 font-medium">Product</th>
                    <th className="px-6 py-3 font-medium">Category</th>
                    <th className="px-6 py-3 font-medium">Type</th>
                    <th className="px-6 py-3 font-medium text-right">Units Sold</th>
                    <th className="px-6 py-3 font-medium text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {loadingData ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-zinc-500">
                        Loading metrics...
                      </td>
                    </tr>
                  ) : !stats || stats.topProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-zinc-500">
                        No order sales recorded yet.
                      </td>
                    </tr>
                  ) : (
                    stats.topProducts.map((tp) => (
                      <tr key={tp.productId} className="hover:bg-zinc-50">
                        <td className="px-6 py-3.5 font-medium text-zinc-900">{tp.name}</td>
                        <td className="px-6 py-3.5 text-zinc-600">{tp.category}</td>
                        <td className="px-6 py-3.5 text-zinc-600 capitalize">{tp.productType}</td>
                        <td className="px-6 py-3.5 text-right font-mono tabular-nums">
                          {tp.unitsSold}
                        </td>
                        <td className="px-6 py-3.5 text-right font-mono font-medium text-zinc-900 tabular-nums">
                          {formatInr(tp.revenueInr)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Products Tab */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Filter products..."
                aria-label="Filter admin products"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <button
              type="button"
              onClick={openNewProductModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Product</span>
            </button>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-500 uppercase">
                  <tr>
                    <th className="px-5 py-3 font-medium">Product</th>
                    <th className="px-5 py-3 font-medium">Category</th>
                    <th className="px-5 py-3 font-medium">Format</th>
                    <th className="px-5 py-3 font-medium text-right">Price</th>
                    <th className="px-5 py-3 font-medium text-right">Stock</th>
                    <th className="px-5 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-zinc-50">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div
                            data-preserve-surface="true"
                            className="w-11 aspect-[4/5] rounded-md bg-white border border-zinc-200 p-0.5 flex items-center justify-center overflow-hidden shrink-0"
                          >
                            <ProductImage
                              src={p.images[0]}
                              alt={p.name}
                              className="w-full h-full object-contain object-center"
                            />
                          </div>
                          <div>
                            <div className="font-medium text-zinc-900">{p.name}</div>
                            <div className="text-xs text-zinc-500">
                              {p.featured ? 'Featured' : 'Standard'}
                              {p.variants.colors && p.variants.colors.length > 0
                                ? ` · ${
                                    p.variants.colors.filter((c) => p.variants.colorImages?.[c])
                                      .length
                                  }/${p.variants.colors.length} color images`
                                : ''}
                              {p.variants.phoneModels && p.variants.phoneModels.length > 0
                                ? ` · ${p.variants.phoneModels.length} phone models`
                                : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-zinc-600">{p.category}</td>
                      <td className="px-5 py-3.5 text-zinc-600 capitalize">{p.productType}</td>
                      <td className="px-5 py-3.5 text-right font-mono font-medium text-zinc-900 tabular-nums">
                        {formatInr(p.priceInr)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-zinc-700 tabular-nums">
                        {p.productType === 'digital' ? 'Unlimited' : p.stock}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditProductModal(p)}
                            aria-label={`Edit ${p.name}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100"
                          >
                            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProduct(p)}
                            aria-label={`Delete ${p.name}`}
                            className="p-2 rounded-lg text-zinc-500 hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Orders Tab */}
      {activeTab === 'orders' && (
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-500 uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">Order</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Items</th>
                  <th className="px-5 py-3 font-medium text-right">Total</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-zinc-50">
                    <td className="px-5 py-3.5">
                      <div className="font-mono text-xs font-semibold text-zinc-900">
                        {order.orderNumber}
                      </div>
                      <div className="text-xs text-zinc-500 tabular-nums">
                        {new Date(order.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-zinc-900">{order.customerName}</div>
                      <div className="text-xs text-zinc-500">{order.customerEmail}</div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-zinc-600">
                      {order.items
                        .map((i) => {
                          const variantDetails = [
                            i.selection.phoneModel,
                            i.selection.size,
                            i.selection.color,
                          ]
                            .filter(Boolean)
                            .join(' · ');
                          return `${i.name}${variantDetails ? ` (${variantDetails})` : ''} ×${
                            i.quantity
                          }`;
                        })
                        .join(', ')}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-medium text-zinc-900 tabular-nums">
                      {formatInr(order.totalInr)}
                    </td>
                    <td className="px-5 py-3.5">
                      <select
                        aria-label={`Update status for order ${order.orderNumber}`}
                        value={order.status}
                        onChange={(e) =>
                          void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                        }
                        className="px-2.5 py-1.5 text-xs font-medium bg-white border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
                      >
                        <option value="pending">Pending</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectedOrder(order)}
                        aria-label={`Inspect order ${order.orderNumber}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Product Add/Edit Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? 'Edit Product' : 'Add Product'}
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 sm:px-8 py-5 border-b border-zinc-200 shrink-0">
              <h2 className="font-display text-xl font-semibold text-zinc-900">
                {editingId ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close product editor"
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-5 space-y-4">
              {prodErrors.form && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {prodErrors.form}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="prod-name" className="block text-xs font-medium text-zinc-700 mb-1">
                    Product Name
                  </label>
                  <input
                    id="prod-name"
                    type="text"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    placeholder="Precision Desk Tray"
                  />
                  {prodErrors.name && <p className="text-xs text-red-600 mt-1">{prodErrors.name}</p>}
                </div>

                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-medium text-zinc-700 mb-1">
                    Category
                  </label>
                  <input
                    id="prod-cat"
                    type="text"
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    placeholder="Apparel, Accessories..."
                  />
                  {prodErrors.category && (
                    <p className="text-xs text-red-600 mt-1">{prodErrors.category}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="prod-type" className="block text-xs font-medium text-zinc-700 mb-1">
                    Product Format
                  </label>
                  <select
                    id="prod-type"
                    value={prodType}
                    onChange={(e) => setProdType(e.target.value as ProductType)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  >
                    <option value="physical">Physical Product</option>
                    <option value="digital">Digital Download</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="prod-price" className="block text-xs font-medium text-zinc-700 mb-1">
                    Price (INR)
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    min="1"
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                  {prodErrors.priceInr && (
                    <p className="text-xs text-red-600 mt-1">{prodErrors.priceInr}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="prod-stock" className="block text-xs font-medium text-zinc-700 mb-1">
                    Stock Quantity
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    min="0"
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                  {prodErrors.stock && (
                    <p className="text-xs text-red-600 mt-1">{prodErrors.stock}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="prod-sizes" className="block text-xs font-medium text-zinc-700 mb-1">
                    Size / License Variants (comma-separated)
                  </label>
                  <input
                    id="prod-sizes"
                    type="text"
                    value={prodSizesText}
                    onChange={(e) => setProdSizesText(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div>
                  <label htmlFor="prod-colors" className="block text-xs font-medium text-zinc-700 mb-1">
                    Color / Edition Variants (comma-separated)
                  </label>
                  <input
                    id="prod-colors"
                    type="text"
                    value={prodColorsText}
                    onChange={(e) => setProdColorsText(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="prod-phone-models" className="block text-xs font-medium text-zinc-700 mb-1">
                    Phone Model Variants (comma-separated, optional)
                  </label>
                  <input
                    id="prod-phone-models"
                    type="text"
                    value={prodPhoneModels.join(', ')}
                    onChange={(e) =>
                      setProdPhoneModels(
                        e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                      )
                    }
                    placeholder="iPhone 13, iPhone 14, iPhone 15, iPhone 16..."
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="prod-tags" className="block text-xs font-medium text-zinc-700 mb-1">
                    Search Tags (comma-separated)
                  </label>
                  <input
                    id="prod-tags"
                    type="text"
                    value={prodTagsText}
                    onChange={(e) => setProdTagsText(e.target.value)}
                    placeholder="oversized, cotton, streetwear, college"
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                {prodType === 'digital' && (
                  <div className="sm:col-span-2">
                    <label htmlFor="prod-digital-name" className="block text-xs font-medium text-zinc-700 mb-1">
                      Digital Deliverable Filename
                    </label>
                    <input
                      id="prod-digital-name"
                      type="text"
                      value={prodDigitalName}
                      onChange={(e) => setProdDigitalName(e.target.value)}
                      placeholder="Design-Assets-Bundle.zip"
                      className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                )}

                {prodType !== 'digital' && (
                  <div className="sm:col-span-2 pt-2">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-zinc-700">
                        Color Variant Images (one per color; unset colors use placeholder)
                      </span>
                    </div>
                    {prodColorsText
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean).length === 0 ? (
                      <div className="border border-dashed border-zinc-300 rounded-xl p-3 bg-zinc-50 text-xs text-zinc-500">
                        Add colors in Color / Edition Variants above to upload one image per color.
                      </div>
                    ) : (
                      <div className="space-y-2 border border-zinc-200 rounded-xl p-3 bg-zinc-50/70">
                        {prodColorsText
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                          .map((color) => {
                            const swatch = getColorSwatchStyle(color);
                            const colorImg = prodColorImages[color]?.trim();
                            const fallbackPlaceholder = prodImagesText
                              .split(/[\n,]+/)
                              .map((s) => s.trim())
                              .filter(Boolean)[0];
                            const isUploading = uploadingImageFor === color;

                            return (
                              <div
                                key={color}
                                className="flex items-center justify-between gap-3 bg-white border border-zinc-200 rounded-lg px-3 py-2"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div
                                    data-preserve-surface="true"
                                    className="w-12 h-9 rounded-md bg-white border border-zinc-200 overflow-hidden shrink-0"
                                  >
                                    <ProductImage
                                      src={colorImg || fallbackPlaceholder}
                                      fallbackSrc={fallbackPlaceholder}
                                      alt={`${color} preview`}
                                      className="w-full h-full object-contain"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-900">
                                      <span
                                        aria-hidden="true"
                                        className={`w-3 h-3 rounded-full shrink-0 border ${
                                          swatch.isLight ? 'border-zinc-300' : 'border-black/15'
                                        }`}
                                        style={{ background: swatch.background }}
                                      />
                                      <span className="truncate">{color}</span>
                                    </div>
                                    <div className="text-[11px] text-zinc-500 truncate">
                                      {colorImg ? 'Custom image uploaded' : 'Using placeholder image'}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 cursor-pointer">
                                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>
                                      {isUploading
                                        ? 'Uploading...'
                                        : colorImg
                                        ? 'Replace'
                                        : 'Upload'}
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      aria-label={`Upload image for ${color}`}
                                      disabled={isUploading}
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        void handleUploadColorImage(color, file);
                                        e.target.value = '';
                                      }}
                                      className="sr-only"
                                    />
                                  </label>

                                  {colorImg && (
                                    <button
                                      type="button"
                                      aria-label={`Remove image for ${color}`}
                                      onClick={() =>
                                        setProdColorImages((prev) => {
                                          const next = { ...prev };
                                          delete next[color];
                                          return next;
                                        })
                                      }
                                      className="px-2 py-1.5 rounded-lg text-xs text-zinc-500 hover:text-red-600 hover:bg-red-50"
                                    >
                                      Reset
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="prod-images" className="block text-xs font-medium text-zinc-700">
                      Default / Placeholder Image URLs (one per line)
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer">
                      <Upload className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {uploadingImageFor === '__main__' ? 'Uploading...' : 'Upload Main Image'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        aria-label="Upload default product image"
                        disabled={uploadingImageFor === '__main__'}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          void handleUploadMainImage(file);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <textarea
                    id="prod-images"
                    rows={2}
                    value={prodImagesText}
                    onChange={(e) => setProdImagesText(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs font-mono border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {PRESET_IMAGES.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setProdImagesText(preset.url)}
                        className="px-2 py-1 text-[11px] rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                      >
                        Use {preset.label}
                      </button>
                    ))}
                  </div>
                  {prodErrors.images && (
                    <p className="text-xs text-red-600 mt-1">{prodErrors.images}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="prod-desc" className="block text-xs font-medium text-zinc-700 mb-1">
                    Description
                  </label>
                  <textarea
                    id="prod-desc"
                    rows={3}
                    value={prodDescription}
                    onChange={(e) => setProdDescription(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                  {prodErrors.description && (
                    <p className="text-xs text-red-600 mt-1">{prodErrors.description}</p>
                  )}
                </div>

                <div className="sm:col-span-2 flex items-center gap-2">
                  <input
                    id="prod-featured"
                    type="checkbox"
                    checked={prodFeatured}
                    onChange={(e) => setProdFeatured(e.target.checked)}
                    className="w-4 h-4 rounded border-zinc-300 text-blue-700 focus:ring-blue-700"
                  />
                  <label htmlFor="prod-featured" className="text-xs font-medium text-zinc-700">
                    Feature this product on the Storefront Home page
                  </label>
                </div>
              </div>
              </div>

              <div className="px-6 sm:px-8 py-4 border-t border-zinc-200 bg-zinc-50/70 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {savingProduct ? 'Saving...' : editingId ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Order Inspector Modal */}
      {inspectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Order ${inspectedOrder.orderNumber}`}
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-zinc-200 shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-200">
              <div>
                <div className="font-mono text-xs text-zinc-500">{inspectedOrder.razorpayPaymentId}</div>
                <h2 className="font-display text-lg font-semibold text-zinc-900">
                  Order {inspectedOrder.orderNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectedOrder(null)}
                aria-label="Close order details"
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-sm text-zinc-700 space-y-1">
              <div>
                <strong>{inspectedOrder.customerName}</strong> · {inspectedOrder.customerEmail} ·{' '}
                {inspectedOrder.customerPhone}
              </div>
              {inspectedOrder.shippingAddress && (
                <div className="text-xs text-zinc-500">
                  {inspectedOrder.shippingAddress.line1}, {inspectedOrder.shippingAddress.city},{' '}
                  {inspectedOrder.shippingAddress.state} {inspectedOrder.shippingAddress.postalCode}
                </div>
              )}
            </div>

            <div className="border border-zinc-200 rounded-xl divide-y divide-zinc-100">
              {inspectedOrder.items.map((item, idx) => {
                const colorSwatch = item.selection.color
                  ? getColorSwatchStyle(item.selection.color)
                  : null;
                return (
                  <div key={`${item.productId}-${idx}`} className="p-3.5 flex items-center gap-3.5">
                    <div
                      data-preserve-surface="true"
                      className="w-12 aspect-[4/5] rounded-lg bg-white border border-zinc-200 p-1 flex items-center justify-center overflow-hidden shrink-0"
                    >
                      <ProductImage
                        src={item.image}
                        alt={item.name}
                        className="w-full h-full object-contain object-center"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-zinc-900 truncate">{item.name}</div>
                      <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                        <span>Qty {item.quantity}</span>
                        {item.selection.phoneModel && (
                          <span>
                            · Model:{' '}
                            <span className="text-zinc-800 font-medium">
                              {item.selection.phoneModel}
                            </span>
                          </span>
                        )}
                        {item.selection.size && <span>· Size: {item.selection.size}</span>}
                        {item.selection.color && colorSwatch && (
                          <span className="inline-flex items-center gap-1">
                            <span>· {item.selection.phoneModel ? 'Design' : 'Color'}:</span>
                            <span
                              aria-hidden="true"
                              className={`w-2.5 h-2.5 rounded-full inline-block border ${
                                colorSwatch.isLight ? 'border-zinc-300' : 'border-black/15'
                              }`}
                              style={{ background: colorSwatch.background }}
                            />
                            <span className="text-zinc-800 font-medium">{item.selection.color}</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="font-mono text-sm font-medium text-zinc-900 tabular-nums shrink-0">
                      {formatInr(item.priceInr * item.quantity)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border border-zinc-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2 bg-zinc-50 border-b border-zinc-200 text-xs font-medium text-zinc-600">
                Email Receipt Log ({inspectedOrder.emailStatus})
              </div>
              <div
                data-preserve-surface="true"
                className="p-4 bg-white text-zinc-900 overflow-x-auto"
                dangerouslySetInnerHTML={{ __html: inspectedOrder.emailHtml }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
