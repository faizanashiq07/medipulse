export type RiskLevel = "critical" | "high" | "medium" | "low";

export type InventoryItem = {
  id: string;
  name: string;
  genericName: string;
  category: string;
  strength: string;
  batch: string;
  expiryDate: string;
  centerId: string;
  centerName: string;
  currentStock: number;
  minStock: number;
  safetyStock: number;
  avgDailyConsumption: number;
  supplier: string;
  expectedDeliveryDate: string | null;
  incomingQuantity: number;
  history: number[];
  supplierLeadTimeDays: number;
};

export type AlertStatus = "open" | "acknowledged" | "resolved";

export type AlertRecord = {
  id: string;
  itemId: string;
  status: AlertStatus;
  createdAt: string;
};

export type TransferRecord = {
  id: string;
  itemId: string;
  itemName: string;
  fromCenterId: string;
  fromCenterName: string;
  toCenterId: string;
  toCenterName: string;
  quantity: number;
  createdAt: string;
  status: "proposed" | "approved" | "rejected";
  proposedBy: string;
  proposedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  expiryRiskUnitsSaved?: number;
  distanceKm?: number;
  transitDays?: number;
  distanceUnknown?: boolean;
  tripsRequired?: number;
};

export type AppData = {
  inventory: InventoryItem[];
  alerts: AlertRecord[];
  transfers: TransferRecord[];
  safetyDays: number;
  seasonalAdjustment: number;
};
