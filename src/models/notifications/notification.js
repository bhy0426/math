const { Model, DataTypes } = require('sequelize');
const { primaryId, required, createdAt } = require('../attributes');

// 수신 기록 하나는 공지 또는 관리자가 작성한 쪽지 중 하나만 참조한다.
module.exports = class Notification extends Model {
    static init(sequelize) {
        return super.init(
            {
                id: primaryId(),
                board_id: DataTypes.INTEGER.UNSIGNED,
                message_id: DataTypes.INTEGER.UNSIGNED,
                user_id: required(DataTypes.INTEGER.UNSIGNED),
                created_at: createdAt(),
                read_at: DataTypes.DATE,
                deleted_at: DataTypes.DATE,
            },
            {
                sequelize,
                modelName: 'notifications',
                tableName: 'notifications',
                timestamps: false,
                indexes: [
                    { unique: true, fields: ['board_id', 'user_id'] },
                    { unique: true, fields: ['message_id', 'user_id'] },
                    { fields: ['user_id', 'deleted_at', 'id'] },
                    { fields: ['user_id', 'deleted_at', 'read_at'] },
                ],
            },
        );
    }

    static associate(db) {
        this.belongsTo(db.Message, { as: 'note', foreignKey: 'message_id', onDelete: 'CASCADE' });
        this.belongsTo(db.Board, { as: 'board', foreignKey: 'board_id', onDelete: 'CASCADE' });
        db.User.hasMany(this, { as: 'notifications', foreignKey: 'user_id', onDelete: 'CASCADE' });
    }
};
