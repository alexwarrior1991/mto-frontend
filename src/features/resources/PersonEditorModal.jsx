import {Button, Group, Modal, Select, SimpleGrid, Stack, TextInput} from '@mantine/core'
import {useForm} from '@mantine/form'
import {PERSON_CATEGORY, PERSON_EMPLOYER} from '../../api/resources/enums.js'
import {newPersonRequest, personPatch} from '../../api/resources/people.js'
import {personLabel} from '../../api/resources/values.js'
import {fullNameOf, isServiceAccount, searchUsers} from '../../api/users/users.js'
import {P} from '../../auth/permissions.js'
import {useSession} from '../../auth/sessionContext.js'
import {ApiError} from '../../api/errors.js'
import {errorMessage} from '../../ui/errors/messages.js'
import {saveErrors} from '../../ui/errors/saveErrors.js'
import {notifySuccess} from '../../ui/notifySuccess.js'
import ServerSearchSelect from '../../ui/ServerSearchSelect.jsx'
import {companyOfSubcontractor, maxLength, PERSON_LENGTHS, required, requiredText} from './resourcesForms.js'
import {resourcesKey, useSavePerson} from './useResources.js'

/** Los usuarios de mto-users que casan con lo escrito, sin las cuentas de servicio: el valor es su nombre de usuario. */
async function searchRealmUsers(text, {signal}) {
    const page = await searchUsers({search: text, max: 20}, {signal})
    return page.content.filter((user) => user.username && !isServiceAccount(user)).map((user) => {
        const name = fullNameOf(user)
        return {value: user.username, label: name && name !== user.username ? `${user.username} · ${name}` : user.username}
    })
}

/**
 * El alta y la modificación de una persona (el port de PersonEditorDialog).
 *
 * - Solo se exige lo evidente: nombre, apellidos y categoría, la empresa de una subcontrata y la
 *   longitud de cada columna. Que un usuario o un número de empleado no se repitan (409 PER-409), o que
 *   la categoría nueva siga valiendo para lo que dirige (409 UNI-001), lo dice el servicio con el diálogo
 *   abierto.
 * - La modificación es un merge-patch con lo que cambió y la versión leída; vaciar lo opcional viaja a
 *   null. Sin cambios, se cierra sin llamar.
 * - El usuario es uno de Keycloak: con users-read se elige buscándolo en mto-users (su nombre de usuario
 *   y su nombre; las cuentas de servicio no se ofrecen, y el leído se ve aunque ya no se encuentre); sin
 *   users-read se escribe, como antes. Que exista lo comprueba mto-resources: su 400 PER-001 se dice en
 *   el campo, con el diálogo abierto.
 *
 * @param {object|null} person la persona que se modifica, o null para el alta
 */
export default function PersonEditorModal({person, onClose}) {
    const creating = person === null
    const form = useForm({
        mode: 'controlled',
        initialValues: {
            firstName: person?.firstName ?? '',
            lastName: person?.lastName ?? '',
            category: PERSON_CATEGORY.isKnown(person?.category) ? person.category : null,
            employer: PERSON_EMPLOYER.isKnown(person?.employer) ? person.employer : 'OWN',
            company: person?.company ?? '',
            employeeNumber: person?.employeeNumber ?? '',
            username: person?.username ?? '',
            phone: person?.phone ?? '',
        },
        validate: {
            firstName: requiredText('El nombre es obligatorio', PERSON_LENGTHS.firstName),
            lastName: requiredText('Los apellidos son obligatorios', PERSON_LENGTHS.lastName),
            category: required('La categoría es obligatoria'),
            employer: required('El empleo es obligatorio'),
            company: companyOfSubcontractor,
            employeeNumber: maxLength(PERSON_LENGTHS.employeeNumber),
            username: maxLength(PERSON_LENGTHS.username),
            phone: maxLength(PERSON_LENGTHS.phone),
        },
    })
    const saving = useSavePerson()
    const readsUsers = useSession().has(P.USERS_READ)
    const fieldErrors = saveErrors(form)

    const save = form.onSubmit((values) => {
        const body = creating ? newPersonRequest(values) : personPatch(person, values)
        if (body === null) {
            onClose()
            return
        }
        saving.mutate({id: creating ? null : person.id, body}, {
            onSuccess: (saved) => {
                notifySuccess(`Guardado ${personLabel(saved ?? person)}`)
                onClose()
            },
            onError: (error) => {
                // El usuario no existe en Keycloak o es una cuenta de servicio: en su campo, diga lo que diga el detalle.
                if (error instanceof ApiError && error.code === 'PER-001') {
                    form.setFieldError('username', errorMessage(error))
                    return
                }
                fieldErrors(error)
            },
        })
    })

    const subcontractor = form.values.employer === 'SUBCONTRACTOR'
    return (
        <Modal opened onClose={onClose} closeOnClickOutside={false} size="lg" title={creating ? 'Nueva persona' : `Modificar ${personLabel(person)}`}>
            <form onSubmit={save} noValidate>
                <Stack>
                    <SimpleGrid cols={{base: 1, sm: 2}}>
                        <TextInput label="Nombre" withAsterisk maxLength={PERSON_LENGTHS.firstName} {...form.getInputProps('firstName')}/>
                        <TextInput label="Apellidos" withAsterisk maxLength={PERSON_LENGTHS.lastName} {...form.getInputProps('lastName')}/>
                        <Select label="Categoría" withAsterisk data={PERSON_CATEGORY.selectable()} allowDeselect={false}
                                {...form.getInputProps('category')}/>
                        <Select label="Empleo" withAsterisk data={PERSON_EMPLOYER.selectable()} allowDeselect={false}
                                {...form.getInputProps('employer')}/>
                        {subcontractor && (
                            <TextInput label="Empresa" withAsterisk maxLength={PERSON_LENGTHS.company} {...form.getInputProps('company')}/>
                        )}
                        <TextInput label="Número de empleado" maxLength={PERSON_LENGTHS.employeeNumber} {...form.getInputProps('employeeNumber')}/>
                        {readsUsers
                            ? (
                                <ServerSearchSelect label="Usuario" description="Su usuario de Keycloak, si entra en las aplicaciones"
                                                    queryKey={resourcesKey('user-picker')} search={searchRealmUsers} clearable
                                                    clearButtonProps={{'aria-label': 'Quitar el usuario'}}
                                                    current={person?.username ? {value: person.username, label: person.username} : null}
                                                    placeholder="Escribe su usuario, su nombre o su email"
                                                    {...form.getInputProps('username')} value={form.values.username || null}
                                                    onChange={(next) => form.setFieldValue('username', next ?? '')}/>
                            )
                            : (
                                <TextInput label="Usuario" description="Su usuario de Keycloak, si entra en las aplicaciones"
                                           maxLength={PERSON_LENGTHS.username} {...form.getInputProps('username')}/>
                            )}
                        <TextInput label="Teléfono" maxLength={PERSON_LENGTHS.phone} {...form.getInputProps('phone')}/>
                    </SimpleGrid>
                    <Group justify="flex-end">
                        <Button variant="default" onClick={onClose}>Cancelar</Button>
                        <Button type="submit" loading={saving.isPending}>Guardar</Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    )
}
