
const prisma = require("../../../config/prisma");

// =====================================
// Audit Log Helper
// =====================================
const createBeneficiaryAuditLog = async (tx, {
    actorId,
    actionType,
    beneficiaryId,
    details
}) => {
    let serializedDetails = JSON.stringify(details);

    // Keep Details within the database column limit (nvarchar 500)
    if (serializedDetails.length > 500) {
        serializedDetails = JSON.stringify({
            Note: "Some audit details omitted",
            ChangedFields: details.ChangedFields || []
        });
    }

    await tx.auditLogs.create({
        data: {
            UserID: Number(actorId),
            ActionType: actionType,
            TableName: "Beneficiaries",
            RecordID: BigInt(beneficiaryId),
            Details: serializedDetails,
            CreatedAt: new Date()
        }
    });
};

// =====================================
// Get All Beneficiaries
// =====================================
const findAllBeneficiaries = async (userId = null) => {
    return prisma.beneficiaries.findMany({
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
    return prisma.beneficiaries.findUnique({
        where: {
            BeneficiaryID: beneficiaryId
        }
    });
};

const findBeneficiaryByIdForOwner = async (beneficiaryId, userId) => {
    return prisma.beneficiaries.findFirst({
        where: {
            BeneficiaryID: beneficiaryId,
            UserID: Number(userId)
        }
    });
};

// =====================================
// Find Duplicate Account Number
// =====================================
const findByAccountNumber = async (
    userId,
    accountNumber,
    excludeId = null
) => {
    return prisma.beneficiaries.findFirst({
        where: {
            UserID: userId,
            AccountNumber: accountNumber,
            ...(excludeId !== null && {
                BeneficiaryID: { not: excludeId }
            })
        }
    });
};

// =====================================
// Create Beneficiary + Audit Log
// =====================================
const createBeneficiary = async (data, audit) => {
    return prisma.$transaction(async (tx) => {
        const beneficiary = await tx.beneficiaries.create({
            data: {
                UserID: data.UserID,
                BeneficiaryName: data.BeneficiaryName,
                AccountNumber: data.AccountNumber,
                Nickname: data.Nickname
            }
        });

        await createBeneficiaryAuditLog(tx, {
            actorId: audit.actorId,
            actionType: "CREATE_BENEFICIARY",
            beneficiaryId: beneficiary.BeneficiaryID,
            details: {
                BeneficiaryName: beneficiary.BeneficiaryName,
                Nickname: beneficiary.Nickname,
                OwnerUserID: beneficiary.UserID
            }
        });

        return beneficiary;
    });
};

// =====================================
// Update Beneficiary + Audit Log
// =====================================
const updateBeneficiary = async (
    beneficiaryId,
    data,
    userId,
    audit
) => {
    return prisma.$transaction(async (tx) => {
        const where = {
            BeneficiaryID: beneficiaryId,
            ...(userId !== undefined && {
                UserID: Number(userId)
            })
        };

        const previous = await tx.beneficiaries.findFirst({
            where
        });

        if (!previous) return null;

        const result = await tx.beneficiaries.updateMany({
            where,
            data
        });

        if (result.count !== 1) return null;

        const updated = await tx.beneficiaries.findFirst({
            where
        });

        if (!updated) return null;

        const changedFields = Object.keys(data);

        await createBeneficiaryAuditLog(tx, {
            actorId: audit.actorId,
            actionType: "UPDATE_BENEFICIARY",
            beneficiaryId,
            details: {
                ChangedFields: changedFields,
                PreviousValues: {
                    BeneficiaryName: previous.BeneficiaryName,
                    Nickname: previous.Nickname
                },
                NewValues: {
                    BeneficiaryName: updated.BeneficiaryName,
                    Nickname: updated.Nickname
                }
            }
        });

        return updated;
    });
};

// =====================================
// Delete Beneficiary + Audit Log
// =====================================
const deleteBeneficiary = async (
    beneficiaryId,
    userId,
    audit
) => {
    return prisma.$transaction(async (tx) => {
        const where = {
            BeneficiaryID: beneficiaryId,
            ...(userId !== undefined && {
                UserID: Number(userId)
            })
        };

        const existing = await tx.beneficiaries.findFirst({
            where
        });

        if (!existing) {
            return { count: 0 };
        }

        const result = await tx.beneficiaries.deleteMany({
            where
        });

        if (result.count !== 1) {
            return { count: 0 };
        }

        await createBeneficiaryAuditLog(tx, {
            actorId: audit.actorId,
            actionType: "DELETE_BENEFICIARY",
            beneficiaryId,
            details: {
                BeneficiaryName: existing.BeneficiaryName,
                OwnerUserID: existing.UserID
            }
        });

        return result;
    });
};

// =====================================
// Export Repository Functions
// =====================================
module.exports = {
    findAllBeneficiaries,
    findBeneficiaryById,
    findBeneficiaryByIdForOwner,
    findByAccountNumber,
    createBeneficiary,
    updateBeneficiary,
    deleteBeneficiary
};
