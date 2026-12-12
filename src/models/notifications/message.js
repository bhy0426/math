const { DataTypes, Model } = require('sequelize');
const { primaryId, required, createdAt } = require('../attributes');

// 직접 작성한 본문은 한 번만 저장하고, 수신자별 상태는 notifications에서 관리한다.
module.exports = class Message extends Model {
    static init(sequelize) {
        return super.init(
            {
                id: primaryId(),
                sender_id: DataTypes.INTEGER.UNSIGNED,
                title: required(DataTypes.STRING(160)),
                content: required(DataTypes.TEXT),
                created_at: createdAt(),
            },
            {
                sequelize,
                tableName: 'direct_messages',
                modelName: 'direct_messages',
                timestamps: false,
            },
        );
    }

    static associate(db) {
        this.belongsTo(db.User, { as: 'sender', foreignKey: 'sender_id', onDelete: 'SET NULL' });
    }
};
