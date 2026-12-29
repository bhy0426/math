const { Model, DataTypes } = require('sequelize');
const { required } = require('../attributes');

// 별도 테이블로 두어 일반 회원 조회·로그인 응답에는 관리자 비고가 실리지 않는다.
module.exports = class MemberNote extends Model {
    static init(sequelize) {
        return super.init(
            {
                user_id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true },
                note: required(DataTypes.STRING(500)),
            },
            { sequelize, modelName: 'member_notes', tableName: 'member_notes', timestamps: false },
        );
    }

    static associate(db) {
        db.User.hasOne(this, { as: 'managerNote', foreignKey: 'user_id', onDelete: 'CASCADE' });
    }
};
