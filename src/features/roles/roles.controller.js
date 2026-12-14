
const rolesService = require("./roles.service");

// Get all roles
const getAllRoles = async (req, res) => {
    try {
        const roles = await rolesService.getAllRoles(req.user);

        return res.status(200).json({
            success: true,
            count: roles.length,
            data: roles
        });
    } catch (error) {
        console.error("Get Roles Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve roles"
        });
    }
};

// Get role by ID
const getRoleById = async (req, res) => {
    try {
        const role = await rolesService.getRoleById(req.params.id, req.user);

        return res.status(200).json({
            success: true,
            data: role
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : "Failed to retrieve role"
        });
    }
};

// Get role by name
const getRoleByName = async (req, res) => {
    try {
        const role = await rolesService.getRoleByName(req.params.name, req.user);

        return res.status(200).json({
            success: true,
            data: role
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : "Failed to retrieve role"
        });
    }
};

// Create role
const createRole = async (req, res) => {
    try {
        const role = await rolesService.createRole(req.body, req.user);

        return res.status(201).json({
            success: true,
            message: "Role created successfully",
            data: role
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : "Failed to create role"
        });
    }
};

// Update role
const updateRole = async (req, res) => {
    try {
        const role = await rolesService.updateRole(
            req.params.id,
            req.body,
            req.user
        );

        return res.status(200).json({
            success: true,
            message: "Role updated successfully",
            data: role
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : "Failed to update role"
        });
    }
};

// Delete role
const deleteRole = async (req, res) => {
    try {
        await rolesService.deleteRole(req.params.id, req.user);

        return res.status(200).json({
            success: true,
            message: "Role deleted successfully"
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            success: false,
            message: error.statusCode ? error.message : "Failed to delete role"
        });
    }
};

module.exports = {
    getAllRoles,
    getRoleById,
    getRoleByName,
    createRole,
    updateRole,
    deleteRole
};


