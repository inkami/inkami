import type { Sequelize } from 'sequelize';

export interface Migration {
    name: string;
    up: (sequelize: Sequelize) => Promise<void>;
}
