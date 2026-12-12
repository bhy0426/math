const { Model, DataTypes } = require('sequelize');
const { required } = require('../attributes');

module.exports = class WebSession extends Model {
    static init(sequelize) {
        return super.init(
            {
                token_hash: { type: DataTypes.CHAR(64).BINARY, primaryKey: true },
                data: DataTypes.JSON,
                expires_at: required(DataTypes.DATE),
                revoked: { ...required(DataTypes.BOOLEAN), defaultValue: false },
            },
            {
                sequelize,
                modelName: 'web_sessions',
                tableName: 'web_sessions',
                timestamps: false,
                freezeTableName: true,
                indexes: [{ name: 'web_sessions_expires_at', fields: ['expires_at'] }],
            },
        );
    }
};
