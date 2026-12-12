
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

const findBeneficiaryByIdForOwner = async (beneficiaryId, userId) => {
    return await prisma.beneficiaries.findFirst({
        where: { BeneficiaryID: beneficiaryId, UserID: Number(userId) }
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
const updateBeneficiary = async (beneficiaryId, data, userId) => {
    const result = await prisma.beneficiaries.updateMany({
        where: { BeneficiaryID: beneficiaryId, ...(userId !== undefined && { UserID: Number(userId) }) },
        data
    });
    if (result.count !== 1) return null;
    return userId === undefined
        ? prisma.beneficiaries.findUnique({ where: { BeneficiaryID: beneficiaryId } })
        : prisma.beneficiaries.findFirst({ where: { BeneficiaryID: beneficiaryId, UserID: Number(userId) } });
};

// =====================================
// Delete Beneficiary
// =====================================
const deleteBeneficiary = async (beneficiaryId, userId) => {
    return await prisma.beneficiaries.deleteMany({
        where: { BeneficiaryID: beneficiaryId, ...(userId !== undefined && { UserID: Number(userId) }) }
    });
};

module.exports = {
    findAllBeneficiaries,
    findBeneficiaryById,
    findBeneficiaryByIdForOwner,
    findByAccountNumber,
    createBeneficiary,
    updateBeneficiary,
    deleteBeneficiary
};
