
const prisma = require("../../../config/prisma");

// =====================================
// Get All Beneficiaries
// =====================================
const findAllBeneficiaries = async (userId = null) => {
    return await prisma.beneficiaries.findMany({
        where: userId === null ? {} : { UserID: userId },
        orderBy: {
            CreatedAt: "desc"
        }
    });
};

// =====================================
// Get Beneficiary By ID
// =====================================
const findBeneficiaryById = async (beneficiaryId) => {
    return await prisma.beneficiaries.findUnique({
        where: {
            BeneficiaryID: beneficiaryId
        }
    });
};

// =====================================
// Find Duplicate Account Number
// =====================================
const findByAccountNumber = async (userId, accountNumber, excludeId = null) => {
    return await prisma.beneficiaries.findFirst({
        where: {
            UserID: userId,
            AccountNumber: accountNumber,
            ...(excludeId !== null && {
                BeneficiaryID: {
                    not: excludeId
                }
            })
        }
    });
};

// =====================================
// Create Beneficiary
// =====================================
const createBeneficiary = async (data) => {
    return await prisma.beneficiaries.create({
        data: {
            UserID: data.UserID,
            BeneficiaryName: data.BeneficiaryName,
            AccountNumber: data.AccountNumber,
            Nickname: data.Nickname
        }
    });
};

// =====================================
// Update Beneficiary
// =====================================
const updateBeneficiary = async (beneficiaryId, data) => {
    return await prisma.beneficiaries.update({
        where: {
            BeneficiaryID: beneficiaryId
        },
        data
    });
};

// =====================================
// Delete Beneficiary
// =====================================
const deleteBeneficiary = async (beneficiaryId) => {
    return await prisma.beneficiaries.delete({
        where: {
            BeneficiaryID: beneficiaryId
        }
    });
};

module.exports = {
    findAllBeneficiaries,
    findBeneficiaryById,
    findByAccountNumber,
    createBeneficiary,
    updateBeneficiary,
    deleteBeneficiary
};
