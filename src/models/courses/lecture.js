const { Model, DataTypes } = require('sequelize');
const { primaryId, required, createdAt } = require('../attributes');

const videoStatuses = ['NO_VIDEO', 'ORIGINAL', 'PROCESSING', 'READY', 'FAILED'];

module.exports = class Lecture extends Model {
    static init(sequelize) {
        return super.init(
            {
                id: primaryId(),
                course_id: required(DataTypes.INTEGER.UNSIGNED),
                title: required(DataTypes.STRING(160)),
                description: required(DataTypes.TEXT),
                position: { ...required(DataTypes.INTEGER.UNSIGNED), defaultValue: 1 },
                is_published: { ...required(DataTypes.BOOLEAN), defaultValue: true },
                youtube_id: DataTypes.STRING(11), // 유튜브 영상 ID. 있으면 유튜브로 재생한다.
                // 아래 네 열은 자체 스트리밍(src/modules/streaming)에서만 쓴다.
                video_file: DataTypes.STRING(80),
                mime_type: DataTypes.STRING(80),
                video_status: { ...required(DataTypes.STRING(20)), defaultValue: 'NO_VIDEO' },
                hls_key: DataTypes.CHAR(36),
                created_at: createdAt(),
            },
            {
                sequelize,
                modelName: 'lectures',
                tableName: 'lectures',
                timestamps: false,
                freezeTableName: true,
                indexes: [
                    { name: 'lectures_course_position', fields: ['course_id', 'position', 'id'] },
                ],
            },
        );
    }

    static associate(db) {
        this.belongsTo(db.Course, { as: 'course', foreignKey: 'course_id', onDelete: 'CASCADE' });
        this.hasMany(db.LectureAccess, {
            as: 'access',
            foreignKey: 'lecture_id',
            onDelete: 'CASCADE',
        });
    }
};

module.exports.videoStatuses = videoStatuses;
