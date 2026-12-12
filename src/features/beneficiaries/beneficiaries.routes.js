
const express = require("express");
const router = express.Router();

const beneficiariesController =
    require("./beneficiaries.controller");

const { authenticateToken } =
    require("../auth/auth.middleware");

const { authorizeOperation } =
    require("../roles/roles.middleware");

// All routes require authentication and permission
router.use(authenticateToken);

// =====================================
// Get All Beneficiaries
// =====================================
router.get(
    "/",
    authorizeOperation({ operation: "beneficiaries:list", action: "list", permission: "ManageBeneficiaries" }),
    beneficiariesController.getAllBeneficiaries
);

// =====================================
// Get Beneficiary By ID
// =====================================
router.get(
    "/:id",
    authorizeOperation({ operation: "beneficiaries:get", action: "read", permission: "ManageBeneficiaries" }),
    beneficiariesController.getBeneficiaryById
);

// =====================================
// Create Beneficiary
// =====================================
router.post(
    "/",
    authorizeOperation({ operation: "beneficiaries:create", action: "create", permission: "ManageBeneficiaries" }),
    beneficiariesController.createBeneficiary
);

// =====================================
// Update Beneficiary
// =====================================
router.put(
    "/:id",
    authorizeOperation({ operation: "beneficiaries:update", action: "update", permission: "ManageBeneficiaries" }),
    beneficiariesController.updateBeneficiary
);

// =====================================
// Delete Beneficiary
// =====================================
router.delete(
    "/:id",
    authorizeOperation({ operation: "beneficiaries:delete", action: "delete", permission: "ManageBeneficiaries" }),
    beneficiariesController.deleteBeneficiary
);

module.exports = router;
