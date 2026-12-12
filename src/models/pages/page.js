const { DataTypes, Model } = require('sequelize');
const { required } = require('../attributes');

module.exports = class Page extends Model {
    static init(sequelize) {
        return super.init(
            {
                slug: { type: DataTypes.STRING(40), primaryKey: true },
                title: required(DataTypes.STRING(255)),
                content: required(DataTypes.TEXT('medium')),
                html: required(DataTypes.TEXT('medium')),
                status: required(DataTypes.ENUM('draft', 'publish', 'private')),
                revision: required(DataTypes.INTEGER.UNSIGNED),
            },
            { sequelize, tableName: 'site_pages', modelName: 'site_pages', timestamps: false },
        );
    }
};
