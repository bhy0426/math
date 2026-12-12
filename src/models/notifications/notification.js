const { Model, DataTypes } = require('sequelize');
const { primaryId, required, createdAt } = require('../attributes');

// 원문은 공지 게시판에만 저장한다. 쪽지함에서 지워도 수신 이력은 남아 중복 발송을 막는다.
module.exports = class Notification extends Model {
    static init(sequelize) {
        return super.init(
            {
                id: primaryId(),
                board_id: required(DataTypes.INTEGER.UNSIGNED),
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
                    { fields: ['user_id', 'deleted_at', 'id'] },
                    { fields: ['user_id', 'deleted_at', 'read_at'] },
                ],
            },
        );
    }

    static associate(db) {
        this.belongsTo(db.Board, { as: 'board', foreignKey: 'board_id', onDelete: 'CASCADE' });
        db.User.hasMany(this, { as: 'notifications', foreignKey: 'user_id', onDelete: 'CASCADE' });
    }
};
