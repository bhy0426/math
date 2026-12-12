const { Model, DataTypes } = require('sequelize');
const { required } = require('../attributes');

module.exports = class LoginAttempt extends Model {
    static init(sequelize) {
        return super.init(
            {
                key_hash: { type: DataTypes.CHAR(64).BINARY, primaryKey: true },
                count: required(DataTypes.INTEGER.UNSIGNED),
                expires_at: required(DataTypes.DATE(3)),
            },
            {
                sequelize,
                modelName: 'login_attempts',
                tableName: 'login_attempts',
                timestamps: false,
                indexes: [{ fields: ['expires_at'] }],
            },
        );
    }
};
