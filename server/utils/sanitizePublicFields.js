/**
 * Picks only explicitly approved keys from a record so sensitive fields
 * (such as credentials, contact info, or internal columns) are never exposed.
 */
function pickApprovedFields(record, approvedFields) {
  if (!record || typeof record !== "object") {
    return record;
  }

  const sanitized = {};

  for (const field of approvedFields) {
    if (
      Object.prototype.hasOwnProperty.call(record, field) &&
      record[field] !== undefined
    ) {
      sanitized[field] = record[field];
    }
  }

  return sanitized;
}

const APPROVED_DELIVERY_FIELDS = [
  "id",
  "pickup",
  "dropoff",
  "priority",
  "status",
  "driver_id",
  "created_at",
  "createdAt",
  "completed_at",
  "completedAt",
];

const APPROVED_DELIVERY_RESULT_FIELDS = [
  "status",
  "deliveryId",
  "driverId",
  "driverName",
  "pickup",
  "dropoff",
  "prediction",
  "driverRecommendations",
  "telemetry",
  "completedAt",
];

const APPROVED_TIMELINE_FIELDS = [
  "assignedAt",
  "pickedUpAt",
  "inTransitAt",
  "deliveredAt",
];

const APPROVED_DRIVER_FIELDS = [
  "id",
  "name",
  "location",
  "status",
  "deliveriesCompleted",
  "avgSpeedKmph",
  "pickupDelaySeconds",
];

const APPROVED_ETA_COMPARISON_FIELDS = [
  "deliveryId",
  "pickup",
  "dropoff",
  "driverName",
  "predictedEtaSeconds",
  "baselineEtaSeconds",
  "simulatedEtaSeconds",
  "deliveredAt",
  "mlAbsoluteErrorSeconds",
  "mlSignedErrorSeconds",
  "baselineAbsoluteErrorSeconds",
  "baselineSignedErrorSeconds",
];

module.exports = {
  pickApprovedFields,
  APPROVED_DELIVERY_FIELDS,
  APPROVED_DELIVERY_RESULT_FIELDS,
  APPROVED_TIMELINE_FIELDS,
  APPROVED_DRIVER_FIELDS,
  APPROVED_ETA_COMPARISON_FIELDS,
};
