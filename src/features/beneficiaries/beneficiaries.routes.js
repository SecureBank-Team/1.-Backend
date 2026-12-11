
const express = require("express");
const router = express.Router();

const beneficiariesController =
    require("./beneficiaries.controller");

const { authenticateToken } =
    require("../auth/auth.middleware");

const { authorizePermission } =
    require("../roles/roles.middleware");

// All routes require authentication and permission
router.use(authenticateToken);
router.use(authorizePermission("ManageBeneficiaries"));

// =====================================
// Get All Beneficiaries
// =====================================
router.get(
    "/",
    beneficiariesController.getAllBeneficiaries
);

// =====================================
// Get Beneficiary By ID
// =====================================
router.get(
    "/:id",
    beneficiariesController.getBeneficiaryById
);

// =====================================
// Create Beneficiary
// =====================================
router.post(
    "/",
    beneficiariesController.createBeneficiary
);

// =====================================
// Update Beneficiary
// =====================================
router.put(
    "/:id",
    beneficiariesController.updateBeneficiary
);

// =====================================
// Delete Beneficiary
// =====================================
router.delete(
    "/:id",
    beneficiariesController.deleteBeneficiary
);

module.exports = router;
