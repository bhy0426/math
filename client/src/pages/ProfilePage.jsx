import { useAuth } from '../shared/auth';
import { api } from '../shared/api';
import { useAction } from '../shared/hooks';
import { Field, Form, Page } from '../shared/components';
import MemberFields, { profileChanges } from '../shared/MemberFields';
import SocialProviders, { useSocialProviders } from '../shared/SocialProviders';

export default function ProfilePage() {
    const { user, setUser, fields, fieldsReady } = useAuth();
    const { providers, error } = useSocialProviders(true);
    const action = useAction();
    return (
        <Page className="page--account" title="내 정보" message={action.message || error}>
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
                <MemberFields values={user} />
                <button className="btn btn-primary">저장</button>
            </Form>
            <SocialProviders
                providers={providers.filter((provider) =>
                    provider.available ? provider.status && !provider.status.linked : true,
                )}
                action="link"
            />
            {providers.some((provider) => provider.available) && (
                <p>비밀번호를 잊었을 때 소셜 인증을 사용하려면 해당 계정을 미리 연결하세요.</p>
            )}
        </Page>
    );
}
