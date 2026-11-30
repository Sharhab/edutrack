"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowLeft, Plus, Package, RefreshCw, Tags, Search, AlertCircle } from "lucide-react";
import api from "../../../../../../lib/axios";

type Category = { _id: string; name: string; description?: string };
type Product = {
  _id: string;
  name: string;
  sku?: string;
  barcode?: string;
  unit?: string;
  costPrice: number;
  sellingPrice: number;
  trackInventory: boolean;
  categoryId?: Category | string | null;
};

const inputClass = "w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400";
const labelClass = "block space-y-1.5 text-sm text-slate-300";

export default function BusinessProductsPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = params.businessId;
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [showProductForm, setShowProductForm] = useState(false);
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [form, setForm] = useState({
    name: "", categoryId: "", sku: "", barcode: "", description: "",
    unit: "piece", costPrice: "0", sellingPrice: "0", trackInventory: true,
  });

  const load = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    setError("");
    try {
      const [productResponse, categoryResponse] = await Promise.all([
        api.get(`/businesses/${businessId}/products`),
        api.get(`/businesses/${businessId}/categories`),
      ]);
      setProducts(productResponse.data?.data ?? []);
      setCategories(categoryResponse.data?.data ?? []);
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to load products and categories.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => { void load(); }, [load]);

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/businesses/${businessId}/categories`, {
        name: categoryName,
        description: categoryDescription,
      });
      setCategoryName("");
      setCategoryDescription("");
      setShowCategoryForm(false);
      setNotice("Product category created.");
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to create category.");
    } finally {
      setSaving(false);
    }
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/businesses/${businessId}/products`, {
        name: form.name,
        ...(form.categoryId ? { categoryId: form.categoryId } : {}),
        sku: form.sku,
        barcode: form.barcode,
        description: form.description,
        unit: form.unit,
        costPrice: Number(form.costPrice),
        sellingPrice: Number(form.sellingPrice),
        trackInventory: form.trackInventory,
        allowNegativeStock: false,
      });
      setForm({
        name: "", categoryId: "", sku: "", barcode: "", description: "",
        unit: "piece", costPrice: "0", sellingPrice: "0", trackInventory: true,
      });
      setShowProductForm(false);
      setNotice("Product created successfully. Add opening stock from Inventory.");
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || "Unable to create product.");
    } finally {
      setSaving(false);
    }
  }

  const filtered = products.filter(product =>
    [product.name, product.sku || "", product.barcode || ""].some(value =>
      value.toLowerCase().includes(search.toLowerCase())
    )
  );

  function categoryNameFor(product: Product) {
    if (!product.categoryId) return "Uncategorised";
    if (typeof product.categoryId === "string") {
      return categories.find(category => category._id === product.categoryId)?.name || "Category";
    }
    return product.categoryId.name;
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/school-admin/businesses/${businessId}`} className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> Business dashboard</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Business inventory</p><h1 className="mt-1 text-2xl font-bold text-white">Products & categories</h1><p className="mt-1 text-sm text-slate-400">Create products, set prices and organise your catalogue.</p></div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setShowCategoryForm(value => !value)} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2.5 text-sm text-slate-200 hover:bg-slate-800"><Tags size={16}/> Category</button>
            <button onClick={() => setShowProductForm(value => !value)} className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-3 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"><Plus size={16}/> Add product</button>
          </div>
        </div>
      </div>

      {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200"><AlertCircle size={17}/>{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-200">{notice}</div>}

      {showCategoryForm && <form onSubmit={createCategory} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="font-semibold text-white">Create category</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <label className={labelClass}>Category name<input required minLength={2} maxLength={80} value={categoryName} onChange={event => setCategoryName(event.target.value)} className={inputClass} placeholder="e.g. School uniforms"/></label>
          <label className={labelClass}>Description (optional)<input maxLength={500} value={categoryDescription} onChange={event => setCategoryDescription(event.target.value)} className={inputClass} placeholder="Short category description"/></label>
        </div>
        <div className="flex gap-2"><button disabled={saving} className="rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50">{saving ? "Saving..." : "Save category"}</button><button type="button" onClick={() => setShowCategoryForm(false)} className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300">Cancel</button></div>
      </form>}

      {showProductForm && <form onSubmit={createProduct} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="font-semibold text-white">Add product</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <label className={labelClass}>Product name<input required minLength={2} maxLength={160} value={form.name} onChange={event => setForm(v => ({...v,name:event.target.value}))} className={inputClass} placeholder="e.g. Primary school uniform"/></label>
          <label className={labelClass}>Category<select value={form.categoryId} onChange={event => setForm(v => ({...v,categoryId:event.target.value}))} className={inputClass}><option value="">No category</option>{categories.map(category => <option key={category._id} value={category._id}>{category.name}</option>)}</select></label>
          <label className={labelClass}>SKU<input maxLength={60} value={form.sku} onChange={event => setForm(v => ({...v,sku:event.target.value}))} className={inputClass} placeholder="Optional product code"/></label>
          <label className={labelClass}>Barcode<input maxLength={100} value={form.barcode} onChange={event => setForm(v => ({...v,barcode:event.target.value}))} className={inputClass} placeholder="Optional barcode"/></label>
          <label className={labelClass}>Unit<input required maxLength={30} value={form.unit} onChange={event => setForm(v => ({...v,unit:event.target.value}))} className={inputClass} placeholder="piece, pack, bottle, kg"/></label>
          <label className={labelClass}>Cost price<input required type="number" min="0" step="0.01" value={form.costPrice} onChange={event => setForm(v => ({...v,costPrice:event.target.value}))} className={inputClass}/></label>
          <label className={labelClass}>Selling price<input required type="number" min="0" step="0.01" value={form.sellingPrice} onChange={event => setForm(v => ({...v,sellingPrice:event.target.value}))} className={inputClass}/></label>
          <label className={labelClass}>Description<input maxLength={1000} value={form.description} onChange={event => setForm(v => ({...v,description:event.target.value}))} className={inputClass} placeholder="Optional product details"/></label>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={form.trackInventory} onChange={event => setForm(v => ({...v,trackInventory:event.target.checked}))} className="h-4 w-4 accent-cyan-400"/> Track stock for this product</label>
        <p className="text-xs text-slate-500">New products start with zero stock. Use Inventory to record opening stock after creating the product.</p>
        <div className="flex gap-2"><button disabled={saving} className="rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50">{saving ? "Saving..." : "Create product"}</button><button type="button" onClick={() => setShowProductForm(false)} className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300">Cancel</button></div>
      </form>}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4"><p className="text-sm text-slate-400">Products</p><p className="mt-1 text-2xl font-bold text-white">{products.length}</p></div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4"><p className="text-sm text-slate-400">Categories</p><p className="mt-1 text-2xl font-bold text-white">{categories.length}</p></div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4"><p className="text-sm text-slate-400">Stock tracked</p><p className="mt-1 text-2xl font-bold text-white">{products.filter(product => product.trackInventory).length}</p></div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4">
          <h2 className="font-semibold text-white">Product catalogue</h2>
          <div className="flex items-center gap-2">
            <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"/><input value={search} onChange={event => setSearch(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white outline-none focus:border-cyan-400" placeholder="Search products"/></div>
            <button onClick={() => void load()} disabled={loading} aria-label="Refresh products" className="rounded-xl border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"><RefreshCw size={16} className={loading ? "animate-spin" : ""}/></button>
          </div>
        </div>
        {loading ? <div className="p-10 text-center text-sm text-slate-400">Loading catalogue...</div> : filtered.length === 0 ? <div className="p-10 text-center"><Package size={30} className="mx-auto mb-2 text-slate-600"/><p className="font-medium text-white">No products found</p><p className="mt-1 text-sm text-slate-400">{search ? "Try another search term." : "Create your first product to populate this catalogue."}</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-950/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">SKU / Barcode</th><th className="px-4 py-3 text-right">Cost</th><th className="px-4 py-3 text-right">Selling price</th><th className="px-4 py-3">Inventory</th></tr></thead><tbody className="divide-y divide-slate-800">{filtered.map(product => <tr key={product._id} className="text-slate-300"><td className="px-4 py-3"><p className="font-medium text-white">{product.name}</p><p className="text-xs text-slate-500">Per {product.unit || "piece"}</p></td><td className="px-4 py-3">{categoryNameFor(product)}</td><td className="px-4 py-3 text-xs">{product.sku || "—"}<br/><span className="text-slate-500">{product.barcode || ""}</span></td><td className="px-4 py-3 text-right">{Number(product.costPrice).toLocaleString("en-NG")}</td><td className="px-4 py-3 text-right font-semibold text-white">{Number(product.sellingPrice).toLocaleString("en-NG")}</td><td className="px-4 py-3">{product.trackInventory ? <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs text-emerald-300">Tracked</span> : <span className="rounded-full bg-slate-700 px-2.5 py-1 text-xs text-slate-300">Not tracked</span>}</td></tr>)}</tbody></table></div>}
      </section>
    </div>
  );
}
