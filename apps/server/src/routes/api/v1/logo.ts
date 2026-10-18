import express from 'express';

const logoRouter = express.Router();

logoRouter.get('/', (req, res) => {
    res.status(301).redirect('/logo.svg');
});

export default logoRouter;
