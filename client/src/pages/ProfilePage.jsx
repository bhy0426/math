import { useAuth } from '../shared/auth';
import { api } from '../shared/api';
import { useAction } from '../shared/hooks';
import { Form, Page } from '../shared/components';
import MemberFields, { profileChanges } from '../shared/MemberFields';
import SocialProviders, { useSocialProviders } from '../shared/SocialProviders';
import './account.css';

function SocialAccounts({ providers }) {
    return (
        <section>
            <h3 data-piece="social-title">소셜 계정 연결</h3>

            {providers
                .filter((provider) => provider.available && provider.status?.linked)
                .map((provider) => (
                    <p className="account-linked" key={provider.key}>
                        {provider.label} 연결됨
                    </p>
                ))}
            <SocialProviders
                providers={providers.filter((provider) =>
                    provider.available ? provider.status && !provider.status.linked : true,
                )}
                action="link"
            />
        </section>
    );
}

export default function ProfilePage() {
    const { user, setUser, fields, fieldsReady } = useAuth();
    const { providers, error } = useSocialProviders(true);
    const action = useAction();
    return (
        <Page
            className="page--account account-panel"
            title="내 정보"
            slug="profile"
            message={action.message || error}
            regions={{
                social: providers.length > 0 && <SocialAccounts providers={providers} />,
            }}
        >
            <Form
                key={JSON.stringify(fields)}
                busy={action.busy || !fieldsReady}
                onSubmit={(form) =>
                    action.run(async () => {
                        const changes = profileChanges(form, user);
                        if (!Object.keys(changes).length)
                            return { message: '수정한 정보가 없습니다.' };
                        const result = await api('PATCH', '/user', changes);
                        setUser(result.user);
                        return result;
                    })
                }
            >
                <h3 data-piece="profile-title">회원 정보</h3>
                <MemberFields values={user} />
                <button data-piece="save-profile" className="btn btn-primary">
                    변경 사항 저장
                </button>
            </Form>
        </Page>
    );
}
