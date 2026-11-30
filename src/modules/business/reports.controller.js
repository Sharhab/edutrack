import { getBusinessSummary, getSalesReport } from "./reports.service.js";

export async function businessSummaryHandler(req, res) {
  const data = await getBusinessSummary(req.business, req.query);
  return res.json({ success: true, data });
}
export async function salesReportHandler(req, res) {
  const data = await getSalesReport(req.business, req.query);
  return res.json({ success: true, data });
}
