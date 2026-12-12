const { DataTypes, Model } = require('sequelize');
const { primaryId, required } = require('../attributes');

module.exports = class PageImage extends Model {
    static init(sequelize) {
        return super.init(
            {
                id: primaryId(),
                url: { ...required(DataTypes.STRING(512)), unique: true },
                title: { ...required(DataTypes.TEXT), defaultValue: '' },
                alt: { ...required(DataTypes.TEXT), defaultValue: '' },
                caption: { ...required(DataTypes.TEXT), defaultValue: '' },
                mime: required(DataTypes.STRING(80)),
                type: { type: DataTypes.VIRTUAL, get: () => 'image' },
                width: DataTypes.INTEGER.UNSIGNED,
                height: DataTypes.INTEGER.UNSIGNED,
                sizes: { ...required(DataTypes.JSON), defaultValue: {} },
            },
            { sequelize, tableName: 'page_images', modelName: 'page_images', timestamps: false },
        );
    }
};
