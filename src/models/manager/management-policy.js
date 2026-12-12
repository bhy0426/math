const { Model, DataTypes } = require('sequelize');

module.exports = class ManagementPolicy extends Model {
    static init(sequelize) {
        return super.init(
            {
                id: { type: DataTypes.TINYINT.UNSIGNED, primaryKey: true },
                master_user_id: DataTypes.INTEGER.UNSIGNED,
            },
            {
                sequelize,
                modelName: 'management_policies',
                tableName: 'management_policies',
                timestamps: false,
                freezeTableName: true,
            },
        );
    }

    static associate(db) {
        this.belongsTo(db.User, {
            as: 'master',
            foreignKey: 'master_user_id',
            onDelete: 'RESTRICT',
            onUpdate: 'RESTRICT',
        });
    }
};
