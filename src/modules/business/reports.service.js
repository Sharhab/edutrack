import { BusinessSale } from "./sale.model.js";
import { BusinessExpense } from "./expense.model.js";
import { BusinessPurchase } from "./purchase.model.js";
import { InventoryBalance } from "./inventory.model.js";

function dateRange(from, to) {
  const start = from ? new Date(from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const end = to ? new Date(to) : new Date();
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    const error = new Error("Invalid report date range");
    error.statusCode = 400;
    throw error;
  }
  return { $gte: start, $lte: end };
}

export async function getBusinessSummary(business, query = {}) {
  const period = dateRange(query.from, query.to);
  const scope = { schoolId: business.schoolId, businessId: business._id };
  const saleMatch = { ...scope, status: "completed", createdAt: period };
  const expenseMatch = { ...scope, expenseDate: period };
  const purchaseMatch = { ...scope, status: "received", receivedAt: period };

  const [sales, expenses, purchases, inventory] = await Promise.all([
    BusinessSale.aggregate([
      { $match: saleMatch },
      { $group: {
        _id: null,
        salesTotal: { $sum: "$total" },
        discountTotal: { $sum: "$discount" },
        costOfGoodsSold: { $sum: { $reduce: {
          input: "$items",
          initialValue: 0,
          in: { $add: ["$value", { $multiply: ["$this.quantity", "$this.unitCost"] }] },
        } } },
        unitsSold: { $sum: { $reduce: {
          input: "$items",
          initialValue: 0,
          in: { $add: ["$value", "$this.quantity"] },
        } } },
        saleCount: { $sum: 1 },
      } },
      { $project: {
        _id: 0,
        salesTotal: 1,
        discountTotal: 1,
        costOfGoodsSold: 1,
        unitsSold: 1,
        saleCount: 1,
      } },
    ]),
    BusinessExpense.aggregate([
      { $match: expenseMatch },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    BusinessPurchase.aggregate([
      { $match: purchaseMatch },
      { $group: { _id: null, total: { $sum: "$total" }, count: { $sum: 1 } } },
    ]),
    InventoryBalance.aggregate([
      { $match: scope },
      { $group: { _id: null, unitsInStock: { $sum: "$quantity" }, productCount: { $sum: 1 } } },
    ]),
  ]);

  const sale = sales[0] || { salesTotal: 0, discountTotal: 0, costOfGoodsSold: 0, unitsSold: 0, saleCount: 0 };
  const expense = expenses[0] || { total: 0, count: 0 };
  const purchase = purchases[0] || { total: 0, count: 0 };
  const stock = inventory[0] || { unitsInStock: 0, productCount: 0 };
  const grossProfit = sale.salesTotal - sale.costOfGoodsSold;

  return {
    period: { from: period.$gte, to: period.$lte },
    sales: { total: sale.salesTotal, discounts: sale.discountTotal, count: sale.saleCount, unitsSold: sale.unitsSold },
    costOfGoodsSold: sale.costOfGoodsSold,
    grossProfit,
    expenses: { total: expense.total, count: expense.count },
    operatingProfit: grossProfit - expense.total,
    purchases: { receivedTotal: purchase.total, count: purchase.count },
    inventory: stock,
    note: "Purchase totals are goods received during the period; they are not deducted again from profit. Profit uses sale-item cost snapshots.",
  };
}

export async function getSalesReport(business, query = {}) {
  const period = dateRange(query.from, query.to);
  return BusinessSale.find({
    schoolId: business.schoolId,
    businessId: business._id,
    status: "completed",
    createdAt: period,
  }).sort({ createdAt: -1 }).limit(500).lean();
}
