import Header from '../../layout/Header';
import Page from '../Page';

const NotFoundPage = () => (
    <Page title="404 - Not Found">
        <Header />
        <main className="flex flex-col items-center justify-center gap-3 mt-20">
            <h1 className="text-3xl font-bold">404 - Not Found</h1>
            <p className="text-lg text-muted-foreground">
                The page you are looking for does not exist.
            </p>
        </main>
    </Page>
);

export default NotFoundPage;
