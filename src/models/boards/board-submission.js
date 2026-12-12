const { Model, DataTypes } = require('sequelize');
const { required } = require('../attributes');

module.exports = class BoardSubmission extends Model {
    static init(sequelize) {
        return super.init(
            {
                key_hash: { type: DataTypes.CHAR(64).BINARY, primaryKey: true },
                content_hash: required(DataTypes.CHAR(64).BINARY),
                receipt: required(DataTypes.CHAR(36).BINARY),
                board_id: DataTypes.INTEGER.UNSIGNED,
            },
            {
                sequelize,
                modelName: 'board_submissions',
                tableName: 'board_submissions',
                timestamps: false,
            },
        );
    }

    static associate(db) {
        this.belongsTo(db.Board, { foreignKey: 'board_id', onDelete: 'SET NULL' });
    }
};
