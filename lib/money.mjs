export function parseQuickExpense(input) {
  const match = input.trim().match(/^(?:₹\s*)?(\d+(?:\.\d{1,2})?)\s+(.+?)\s*$/);
  if (!match) return null;
  const [rupees, fraction = ""] = match[1].split(".");
  const paise = Number(rupees) * 100 + Number((fraction + "00").slice(0, 2));
  if (!Number.isSafeInteger(paise) || paise < 0) return null;
  return { amountPaise: paise, title: match[2] };
}

export function sumPaise(rows) {
  return rows.reduce((total, row) => total + Number(row.amount_paise), 0);
}

export function monthBounds(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { from: month + "-01", through: month + "-" + String(lastDay).padStart(2, "0") };
}
