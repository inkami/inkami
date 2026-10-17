#!/usr/bin/env node
import readline from 'readline';
import bcrypt from 'bcrypt';
import { Sequelize } from 'sequelize';
import fs from 'fs';

async function resetPassword(dbPath, username) {
    if (!username) {
        console.error('Username is required for password reset.');
        process.exit(1);
    }

    if (!fs.existsSync(dbPath)) {
        console.error(`Database file not found at path: ${dbPath}`);
        process.exit(1);
    }

    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    const question = (prompt) => new Promise((resolve) => rl.question(prompt, resolve));

    const password = await question('Enter new password: ');
    const confirm = await question('Confirm new password: ');

    rl.close();

    if (password !== confirm) {
        console.error('Passwords do not match!');
        process.exit(1);
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const sequelize = new Sequelize({
        dialect: 'sqlite',
        storage: dbPath,
        logging: false,
    });

    const db = await sequelize.authenticate().then(() => sequelize.getQueryInterface().sequelize);

    const [, affectedRows] = await db.query(
        'UPDATE users SET password = :pwd WHERE username = :user',
        {
            replacements: {
                pwd: hashedPassword,
                user: username,
            },
            type: Sequelize.QueryTypes.UPDATE,
        }
    );

    if (affectedRows <= 0) {
        console.error('No user updated. Check username and DB path.');
        process.exit(2);
    }

    console.log(`Password successfully reset for user "${username}".`);
    db.close();
}

async function disableTwoFactorAuth(dbPath, username) {
    if (!username) {
        console.error('Username is required to disable two-factor authentication.');
        process.exit(1);
    }

    if (!fs.existsSync(dbPath)) {
        console.error(`Database file not found at path: ${dbPath}`);
        process.exit(1);
    }

    const sequelize = new Sequelize({
        dialect: 'sqlite',
        storage: dbPath,
        logging: false,
    });

    const db = await sequelize.authenticate().then(() => sequelize.getQueryInterface().sequelize);

    const [, affectedRows] = await db.query(
        'UPDATE users SET totp_enabled = 0 AND totp_secret = NULL AND totp_backup_codes = NULL WHERE username = :user',
        {
            replacements: {
                user: username,
            },
            type: Sequelize.QueryTypes.UPDATE,
        }
    );

    if (affectedRows <= 0) {
        console.error('No user updated. Check username and DB path.');
        process.exit(2);
    }

    console.log(`Two-factor authentication disabled for user "${username}".`);
    db.close();
}

const [, , command, username] = process.argv;

const DEFAULT_DB_PATH = 'config/data.sqlite';
const dbPath =
    process.argv[4] ||
    (process.env.CONFIG_PATH ? `${process.env.CONFIG_PATH}/data.sqlite` : DEFAULT_DB_PATH);

switch (command) {
    case 'pwd-reset':
        resetPassword(dbPath, username).catch((err) => {
            console.error('Error:', err);
            process.exit(99);
        });
        break;
    case '2fa-disable':
        disableTwoFactorAuth(dbPath, username).catch((err) => {
            console.error('Error:', err);
            process.exit(99);
        });
        break;
    default: {
        const binName = process.argv[1].split('/').pop();
        console.log(`Usage: ${binName} <command> <username> [dbPath]\n`);
        console.log('Commands:');
        console.log(
            '  pwd-reset <username> [dbPath]        Reset the password for the specified user'
        );
        console.log(
            '  2fa-disable <username> [dbPath]      Disable two-factor authentication for the specified user'
        );
        process.exit(1);
    }
}
